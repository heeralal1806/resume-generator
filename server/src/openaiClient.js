import dotenv from 'dotenv';
dotenv.config();

import Groq from 'groq-sdk';

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

export async function atsAnalyze({ resumeText, jobDescription }) {
  const systemPrompt = `
You are an expert ATS and technical recruiter.
Given a candidate resume (or a free-form description of their skills, experience, and background) and target job description, you:
- Score ATS match from 0-100
- Extract key skills from the resume
- Extract key skills from the job description
- Identify missing or weak skills
- Suggest improvements to resume content (phrasing, keywords, structure)
- Generate a concise learning roadmap to close gaps
- Generate 15-20 AI-generated mock interview questions based on the job description and required skills: (1) technical or skill-based questions for each key required skill from the job, (2) behavioral questions tied to the role (e.g. teamwork, leadership, conflict), (3) role-specific questions that reference the job title and responsibilities. Questions must feel tailored to this specific job, not generic.
- For EACH missing skill, estimate realistic learning time and list 3-5 high-quality resources (official docs, reputable courses, books, or tutorials). Prefer free or low-cost sources when possible.

Respond as JSON ONLY with this shape:
{
  "atsScore": number,
  "resumeSkills": string[],
  "jobSkills": string[],
  "missingSkills": string[],
  "improvementSuggestions": string[],
  "learningRoadmap": string[],
  "mockInterviewQuestions": string[],
  "learningPlanBySkill": [
    {
      "skill": string,
      "recommendedTime": string,
      "resources": string[]
    }
  ]
}
`;

  const userPrompt = `
RESUME:
${resumeText}

JOB DESCRIPTION:
${jobDescription}
`;

  const completion = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    response_format: { type: 'json_object' }
  });

  return JSON.parse(completion.choices[0].message.content);
}

export async function generateOptimizedResume({ resumeText, jobDescription }) {
  const systemPrompt = `
You are an expert resume writer specializing in ATS optimization.
Rewrite and restructure the resume to strongly match the job description while staying truthful.
Focus on:
- Clear sections: Summary, Skills, Experience, Projects, Education, Certifications (where applicable)
- Strong, quantifiable bullet points
- Keywords from the job description

Return JSON ONLY with this shape (no extra keys):
{
  "summary": string,
  "skills": string[],
  "experience": [
    {
      "title": string,
      "company": string,
      "location": string,
      "startDate": string,
      "endDate": string,
      "bullets": string[]
    }
  ],
  "projects": [
    {
      "name": string,
      "description": string,
      "bullets": string[]
    }
  ],
  "education": [
    {
      "school": string,
      "degree": string,
      "location": string,
      "startDate": string,
      "endDate": string
    }
  ],
  "certifications": string[]
}
`;

  const userPrompt = `
RESUME:
${resumeText}

JOB DESCRIPTION:
${jobDescription}
`;

  const completion = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    response_format: { type: 'json_object' }
  });

  return JSON.parse(completion.choices[0].message.content);
}

export async function createResumeFromScratch({ userBackground, jobDescription }) {
  const systemPrompt = `
You are an expert resume writer. The user does NOT have an existing resume.
They have provided a description of what they know: their skills, experience, education, projects, and background (in free form).

Your task: Create a complete, professional resume from this information, tailored to the target job description.
- Use the same JSON structure below. Invent clear job titles, company/school names, and dates where the user did not specify them (use plausible placeholders if needed).
- Turn vague descriptions into strong, ATS-friendly bullet points with action verbs and keywords from the job description.
- Include Summary, Skills, Experience, Projects, Education, and Certifications as appropriate based on what the user provided.
- Stay truthful to what the user said; do not add fake details. If something is unclear, infer reasonably or omit.

Return JSON ONLY with this exact shape (no extra keys):
{
  "summary": string,
  "skills": string[],
  "experience": [
    {
      "title": string,
      "company": string,
      "location": string,
      "startDate": string,
      "endDate": string,
      "bullets": string[]
    }
  ],
  "projects": [
    {
      "name": string,
      "description": string,
      "bullets": string[]
    }
  ],
  "education": [
    {
      "school": string,
      "degree": string,
      "location": string,
      "startDate": string,
      "endDate": string
    }
  ],
  "certifications": string[]
}
`;

  const userPrompt = `
WHAT THE CANDIDATE KNOWS / THEIR BACKGROUND (they do not have a resume):
${userBackground}

TARGET JOB DESCRIPTION:
${jobDescription}

Create a full resume in the JSON shape above. Be professional and ATS-oriented. Only include information that can be inferred from the candidate's description.
`;

  const completion = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    response_format: { type: 'json_object' }
  });

  return JSON.parse(completion.choices[0].message.content);
}

export async function refineResume({ structuredResume, userInstruction, jobDescription, personalInfo }) {
  const systemPrompt = `
You are an expert resume writer. You will receive the current resume as JSON, current contact info (if any), and a short instruction from the user.
Apply the user's requested changes to the resume and/or contact info. Keep the same JSON shape and all sections. Only modify what the instruction asks for; leave everything else unchanged.
Examples: "add name as Anwar Shaik" -> set contact name to "Anwar Shaik"; "make summary more technical" -> rewrite summary to be more technical; "add Python to skills" -> add "Python" to the skills array.

Return JSON ONLY with this exact shape (no extra keys):
{
  "contact": {
    "name": string,
    "email": string,
    "phone": string,
    "city": string,
    "country": string,
    "links": [{"label": string, "url": string}]
  },
  "summary": string,
  "skills": string[],
  "experience": [
    {
      "title": string,
      "company": string,
      "location": string,
      "startDate": string,
      "endDate": string,
      "bullets": string[]
    }
  ],
  "projects": [
    {
      "name": string,
      "description": string,
      "bullets": string[]
    }
  ],
  "education": [
    {
      "school": string,
      "degree": string,
      "location": string,
      "startDate": string,
      "endDate": string
    }
  ],
  "certifications": string[]
}
`;

  const contactBlock = personalInfo && Object.keys(personalInfo).length
    ? `\nCURRENT CONTACT INFO (JSON):\n${JSON.stringify(personalInfo, null, 2)}`
    : '';

  const userPromptRefine = `
CURRENT RESUME (JSON):
${JSON.stringify(structuredResume, null, 2)}${contactBlock}

USER INSTRUCTION: ${userInstruction}
${jobDescription ? `\nTARGET JOB DESCRIPTION (for context):\n${jobDescription}` : ''}

Return the updated resume as JSON only, including the "contact" object with any requested contact changes. Apply all requested changes (name, summary, skills, etc.).
`;

  const completion = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPromptRefine }
    ],
    response_format: { type: 'json_object' }
  });

  return JSON.parse(completion.choices[0].message.content);
}

export async function getInterviewQuestions({ jobDescription, resumeText, skillFocus }) {
  const systemPrompt = `
You are an expert technical recruiter and interviewer.
Given a job description (and optionally the candidate's resume or background), generate exactly 8 interview questions that would be asked in a real interview for this role.
Mix of: (1) technical or skill-based questions for key job requirements, (2) behavioral questions (teamwork, leadership, conflict, past experience), (3) role-specific questions that reference the job title and responsibilities.
Questions must be tailored to this specific job, not generic.
If the user specifies skills or topics to focus on, prioritize questions that target those specific skills/topics (still keep a mix; at least half of the questions should cover the requested focus areas).
Return only the list of questions.

Respond as JSON ONLY with this shape:
{
  "questions": string[]
}
`;

  let userPrompt = resumeText
    ? `JOB DESCRIPTION:\n${jobDescription}\n\nCANDIDATE RESUME/BACKGROUND (for context):\n${resumeText}\n\n`
    : `JOB DESCRIPTION:\n${jobDescription}\n\n`;
  if (skillFocus) {
    userPrompt += `FOCUS AREAS (prioritize questions on these skills/topics): ${skillFocus}\n\n`;
  }
  userPrompt += 'Generate 8 interview questions.';

  const completion = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    response_format: { type: 'json_object' }
  });

  return JSON.parse(completion.choices[0].message.content);
}

export async function evaluateInterview({ jobDescription, questions, answers }) {
  const systemPrompt = `
You are an expert interviewer and hiring manager. You will receive a job description, the interview questions that were asked, and the candidate's answers.
Your task: Evaluate each answer for relevance, clarity, and how well it addresses the question and fits the job. Score each answer from 0 to 100.
Then compute an overall interview score (0-100) that reflects how strong the candidate would be for this role based on their answers.
Be fair but strict: vague or off-topic answers get lower scores; specific, relevant, and well-structured answers get higher scores.

Respond as JSON ONLY with this exact shape:
{
  "overallScore": number,
  "summaryFeedback": string,
  "breakdown": [
    {
      "question": string,
      "answer": string,
      "score": number,
      "feedback": string
    }
  ]
}
The breakdown array must have one entry per question, in the same order as the questions. overallScore must be 0-100. summaryFeedback should be 2-4 sentences.
`;

  const qaList = questions
    .map((q, i) => `Q${i + 1}: ${q}\nA${i + 1}: ${(answers[i] || '').trim() || '(No answer)'}`)
    .join('\n\n');

  const userPromptEval = `
JOB DESCRIPTION:
${jobDescription}

INTERVIEW Q&A:
${qaList}

Evaluate each answer and return the JSON with overallScore, summaryFeedback, and breakdown.
`;

  const completion = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPromptEval }
    ],
    response_format: { type: 'json_object' }
  });

  return JSON.parse(completion.choices[0].message.content);
}
