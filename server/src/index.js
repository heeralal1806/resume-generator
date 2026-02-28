import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { atsAnalyze, generateOptimizedResume, createResumeFromScratch, refineResume, getInterviewQuestions, evaluateInterview } from './openaiClient.js';
import { query } from './db.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

app.use(cors({ origin: clientOrigin, credentials: true }));
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/ats/analyze', async (req, res) => {
  try {
    const { resumeText, jobDescription, userId } = req.body;
    if (!resumeText || !jobDescription) {
      return res.status(400).json({ error: 'resumeText and jobDescription are required' });
    }

    const analysis = await atsAnalyze({ resumeText, jobDescription });

    if (userId) {
      try {
        await query(
          `
          INSERT INTO ats_analyses (user_id, resume_text, job_description, ats_score, resume_skills, job_skills, missing_skills)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          `,
          [
            userId,
            resumeText,
            jobDescription,
            analysis.atsScore,
            analysis.resumeSkills,
            analysis.jobSkills,
            analysis.missingSkills
          ]
        );
      } catch (dbErr) {
        console.error('Error saving analysis:', dbErr.message);
      }
    }

    res.json(analysis);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to analyze resume', details: err.message });
  }
});

app.post('/api/ats/generate-resume', async (req, res) => {
  try {
    const { resumeText, jobDescription, createFromScratch } = req.body;
    if (!jobDescription || !jobDescription.trim()) {
      return res.status(400).json({ error: 'jobDescription is required' });
    }
    const text = (resumeText || '').trim();
    if (!text) {
      return res.status(400).json({
        error: 'Provide either your resume text or a description of your skills, experience, and background.'
      });
    }

    const structuredResume = createFromScratch
      ? await createResumeFromScratch({ userBackground: text, jobDescription })
      : await generateOptimizedResume({ resumeText: text, jobDescription });
    res.json(structuredResume);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate optimized resume', details: err.message });
  }
});

app.post('/api/ats/refine-resume', async (req, res) => {
  try {
    const { structuredResume, userInstruction, jobDescription, personalInfo } = req.body;
    if (!structuredResume || !userInstruction || !userInstruction.trim()) {
      return res.status(400).json({
        error: 'structuredResume and userInstruction are required'
      });
    }

    const updated = await refineResume({
      structuredResume,
      userInstruction: userInstruction.trim(),
      jobDescription: jobDescription || '',
      personalInfo: personalInfo || null
    });
    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to apply changes to resume', details: err.message });
  }
});

// Simple route to fetch interview questions only
app.post('/api/ats/mock-interview', async (req, res) => {
  try {
    const { resumeText, jobDescription } = req.body;
    if (!resumeText || !jobDescription) {
      return res.status(400).json({ error: 'resumeText and jobDescription are required' });
    }

    const analysis = await atsAnalyze({ resumeText, jobDescription });
    res.json({
      mockInterviewQuestions: analysis.mockInterviewQuestions || []
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate mock interview questions', details: err.message });
  }
});

// AI Interview Platform: get questions for job
app.post('/api/ats/interview-questions', async (req, res) => {
  try {
    const { jobDescription, resumeText, skillFocus } = req.body;
    if (!jobDescription || !jobDescription.trim()) {
      return res.status(400).json({ error: 'jobDescription is required' });
    }
    const result = await getInterviewQuestions({
      jobDescription: jobDescription.trim(),
      resumeText: (resumeText || '').trim() || undefined,
      skillFocus: (skillFocus || '').trim() || undefined
    });
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate interview questions', details: err.message });
  }
});

// AI Interview Platform: score answers and return overall score
app.post('/api/ats/interview-score', async (req, res) => {
  try {
    const { jobDescription, questions, answers } = req.body;
    if (!jobDescription || !jobDescription.trim() || !Array.isArray(questions) || !Array.isArray(answers)) {
      return res.status(400).json({ error: 'jobDescription, questions array, and answers array are required' });
    }
    if (questions.length !== answers.length) {
      return res.status(400).json({ error: 'questions and answers must have the same length' });
    }
    const result = await evaluateInterview({
      jobDescription: jobDescription.trim(),
      questions,
      answers
    });
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to evaluate interview', details: err.message });
  }
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});

