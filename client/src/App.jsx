import { useState } from 'react';
import axios from 'axios';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
// Use browser bundle to avoid Vite pre-bundle failing on mammoth's require("underscore")
import mammoth from 'mammoth/mammoth.browser.js';
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

GlobalWorkerOptions.workerSrc = pdfjsWorker;

const API_BASE = 'http://localhost:5000';

const TEMPLATES = [
  { id: 'clean', label: 'Clean ATS', style: 'Minimal, single-column' },
  { id: 'modern', label: 'Modern Gradient', style: 'Subtle color accents' },
  { id: 'compact', label: 'Compact Pro', style: 'Dense, tech-focused' },
  { id: 'two-column', label: 'Two-Column', style: 'Skills sidebar' },
  { id: 'executive', label: 'Executive', style: 'Bold heading, spacious' },
  { id: 'product', label: 'Product', style: 'Impact-driven bullets' },
  { id: 'engineering', label: 'Engineering', style: 'Tech stack forward' },
  { id: 'data', label: 'Data & ML', style: 'Metrics, models, tools' },
  { id: 'student', label: 'Early Career', style: 'Projects up front' },
  { id: 'designer', label: 'Designer', style: 'Hierarchy & whitespace' }
];

function App() {
  const [resumeText, setResumeText] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [structuredResume, setStructuredResume] = useState(null);
  const [selectedTemplate, setSelectedTemplate] = useState('clean');
  const [error, setError] = useState('');
  const [showEditSections, setShowEditSections] = useState(false);
  const [refineInstruction, setRefineInstruction] = useState('');
  const [refining, setRefining] = useState(false);
  const [createFromScratch, setCreateFromScratch] = useState(false);
  const [interviewQuestions, setInterviewQuestions] = useState([]);
  const [interviewAnswers, setInterviewAnswers] = useState([]);
  const [interviewResult, setInterviewResult] = useState(null);
  const [interviewLoading, setInterviewLoading] = useState(false);
  const [interviewScoring, setInterviewScoring] = useState(false);
  const [interviewSkillFocus, setInterviewSkillFocus] = useState('');
  const [personalInfo, setPersonalInfo] = useState({
    name: '',
    city: '',
    country: '',
    email: '',
    phone: '',
    links: [] // [{ label: 'LinkedIn', url: '...' }, ...]
  });

  const handleResumeFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const name = file.name.toLowerCase();
      const isPdf =
        file.type === 'application/pdf' || name.endsWith('.pdf');
      const isDocx =
        file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        name.endsWith('.docx');

      if (isPdf) {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await getDocument({ data: arrayBuffer }).promise;
        let text = '';
        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
          const page = await pdf.getPage(pageNum);
          const content = await page.getTextContent();
          const strings = content.items.map((item) => item.str);
          text += strings.join(' ') + '\n';
        }

        if (text.trim()) {
          setResumeText((prev) => prev || text);
          setCreateFromScratch(false);
        } else {
          setError('Could not extract text from PDF. Paste your resume text instead.');
        }
      } else if (isDocx) {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        const text = (result.value || '').trim();
        if (text) {
          setResumeText((prev) => prev || text);
          setCreateFromScratch(false);
        } else {
          setError('Could not extract text from Word document. Paste your resume text instead.');
        }
      } else {
        const text = await file.text();
        if (text) {
          setResumeText((prev) => prev || text);
        } else {
          setError('Could not read file. Paste your resume text instead.');
        }
      }
    } catch (e) {
      console.error(e);
      setError('There was a problem reading your file. Paste your resume text instead.');
    }
  };

  const runAnalysis = async () => {
    if (!resumeText.trim() || !jobDescription.trim()) {
      setError('Please provide your resume or experience description, and the job description.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const { data } = await axios.post(`${API_BASE}/api/ats/analyze`, {
        resumeText,
        jobDescription
      });
      setAnalysis(data);
    } catch (err) {
      console.error(err);
      setError('Failed to analyze resume. Check server and API keys.');
    } finally {
      setLoading(false);
    }
  };

  const autoFillPersonalInfoFromResume = () => {
    if (!resumeText.trim()) return;

    const text = resumeText;
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const emailRegex = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
    const phoneRegex = /(\+\d{1,3}[\s-]?\(?\d+\)?[\d\s-]{5,}|\d{3,4}[\s-]?\d{6,})/;
    const urlRegex = /https?:\/\/[^\s)]+/gi;

    const emailMatch = text.match(emailRegex);
    const phoneMatch = text.match(phoneRegex);
    const urls = text.match(urlRegex) || [];

    const headerLine =
      (emailMatch &&
        lines.find((l) => l.toLowerCase().includes(emailMatch[0].toLowerCase()))) ||
      lines[0] ||
      '';

    let nameGuess = '';
    if (emailMatch && headerLine.includes(emailMatch[0])) {
      nameGuess = headerLine.slice(0, headerLine.indexOf(emailMatch[0])).trim();
      nameGuess = nameGuess.replace(/[|•·,\-]+$/g, '').trim();
      if (nameGuess.split(' ').length > 4 || nameGuess.length < 3) {
        nameGuess = '';
      }
    }

    const linkedInUrl = urls.find((u) => u.toLowerCase().includes('linkedin'));
    const githubUrl = urls.find((u) => u.toLowerCase().includes('github'));
    const otherUrls = urls.filter(
      (u) =>
        u !== linkedInUrl &&
        u !== githubUrl &&
        !u.toLowerCase().includes('linkedin') &&
        !u.toLowerCase().includes('github')
    );

    const linksArray = [
      ...(linkedInUrl ? [{ label: 'LinkedIn', url: linkedInUrl }] : []),
      ...(githubUrl ? [{ label: 'GitHub', url: githubUrl }] : []),
      ...otherUrls.map((u) => ({ label: 'Link', url: u }))
    ];

    setPersonalInfo((prev) => ({
      ...prev,
      name: prev.name || nameGuess,
      city: prev.city,
      country: prev.country,
      email: prev.email || (emailMatch ? emailMatch[0] : ''),
      phone: prev.phone || (phoneMatch ? phoneMatch[0] : ''),
      links: prev.links?.length ? prev.links : linksArray
    }));
  };

  const generateResume = async () => {
    if (!resumeText.trim() || !jobDescription.trim()) {
      setError('Please provide your resume or a description of what you know, and the job description.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      if (!createFromScratch) autoFillPersonalInfoFromResume();

      const { data } = await axios.post(`${API_BASE}/api/ats/generate-resume`, {
        resumeText: resumeText.trim(),
        jobDescription: jobDescription.trim(),
        createFromScratch
      });
      setStructuredResume(data);
    } catch (err) {
      console.error(err);
      setError('Failed to generate optimized resume. Check server and API keys.');
    } finally {
      setLoading(false);
    }
  };

  const startInterview = async () => {
    if (!jobDescription.trim()) {
      setError('Enter the job description to start an AI interview.');
      return;
    }
    setError('');
    setInterviewLoading(true);
    setInterviewResult(null);
    try {
      const { data } = await axios.post(`${API_BASE}/api/ats/interview-questions`, {
        jobDescription: jobDescription.trim(),
        resumeText: resumeText.trim() || undefined,
        skillFocus: interviewSkillFocus.trim() || undefined
      });
      const questions = data.questions || [];
      setInterviewQuestions(questions);
      setInterviewAnswers(questions.map(() => ''));
    } catch (err) {
      console.error(err);
      setError('Failed to load interview questions. Check server and API keys.');
    } finally {
      setInterviewLoading(false);
    }
  };

  const submitInterviewForScore = async () => {
    if (!jobDescription.trim() || !interviewQuestions.length) return;
    setError('');
    setInterviewScoring(true);
    try {
      const { data } = await axios.post(`${API_BASE}/api/ats/interview-score`, {
        jobDescription: jobDescription.trim(),
        questions: interviewQuestions,
        answers: interviewAnswers
      });
      setInterviewResult(data);
    } catch (err) {
      console.error(err);
      setError('Failed to evaluate interview. Check server and API keys.');
    } finally {
      setInterviewScoring(false);
    }
  };

  const setInterviewAnswer = (index, value) => {
    setInterviewAnswers((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const resetInterview = () => {
    setInterviewQuestions([]);
    setInterviewAnswers([]);
    setInterviewResult(null);
  };

  const applyRefine = async () => {
    if (!structuredResume || !refineInstruction.trim()) {
      setError('Enter instructions for how to change the resume.');
      return;
    }
    setError('');
    setRefining(true);
    try {
      const { data } = await axios.post(`${API_BASE}/api/ats/refine-resume`, {
        structuredResume,
        userInstruction: refineInstruction.trim(),
        jobDescription: jobDescription.trim() || undefined,
        personalInfo
      });
      setStructuredResume(data);
      if (data.contact && typeof data.contact === 'object') {
        setPersonalInfo((prev) => ({
          ...prev,
          ...data.contact,
          links: Array.isArray(data.contact.links) ? data.contact.links : prev.links
        }));
      }
      setRefineInstruction('');
    } catch (err) {
      console.error(err);
      setError('Failed to apply changes. Check server and API keys.');
    } finally {
      setRefining(false);
    }
  };

  const exportPdf = async () => {
    const element = document.getElementById('resume-preview');
    if (!element) return;
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true
    });
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    let position = 0;
    let heightLeft = imgHeight;

    pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;

    while (heightLeft > 0) {
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
    }

    pdf.save('ats-optimized-resume.pdf');
  };

  const skillsToLearn = analysis?.missingSkills || [];
  const totalJobSkills = analysis?.jobSkills?.length || 0;
  const learningPlanBySkill = analysis?.learningPlanBySkill || [];
  const atsScore = analysis != null ? Math.min(Math.max(analysis.atsScore ?? 0, 0), 100) : 0;
  const skillsInputValue =
    structuredResume?.skills && structuredResume.skills.length
      ? structuredResume.skills.join(', ')
      : '';

  const handleSummaryChange = (value) => {
    setStructuredResume((prev) => (prev ? { ...prev, summary: value } : prev));
  };

  const handleSkillsChange = (value) => {
    const parsed =
      value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean) || [];
    setStructuredResume((prev) => (prev ? { ...prev, skills: parsed } : prev));
  };

  const updateArraySectionItem = (sectionKey, index, field, value) => {
    setStructuredResume((prev) => {
      if (!prev) return prev;
      const section = Array.isArray(prev[sectionKey]) ? [...prev[sectionKey]] : [];
      const existing = section[index] || {};
      section[index] = { ...existing, [field]: value };
      return { ...prev, [sectionKey]: section };
    });
  };

  const updateBullets = (sectionKey, index, value) => {
    const bullets =
      value
        .split('\n')
        .map((b) => b.trim())
        .filter(Boolean) || [];
    updateArraySectionItem(sectionKey, index, 'bullets', bullets);
  };

  const updatePersonalInfo = (field, value) => {
    setPersonalInfo((prev) => ({ ...prev, [field]: value }));
  };

  const updateLink = (index, field, value) => {
    setPersonalInfo((prev) => {
      const arr = Array.isArray(prev.links) ? prev.links : [];
      const links = [...arr];
      const item = links[index];
      const base =
        item && typeof item === 'object' ? item : { label: '', url: '' };
      links[index] = { ...base, [field]: value };
      return { ...prev, links };
    });
  };

  const addLink = () => {
    setPersonalInfo((prev) => ({
      ...prev,
      links: [...(Array.isArray(prev.links) ? prev.links : []), { label: '', url: '' }]
    }));
  };

  const removeLink = (index) => {
    setPersonalInfo((prev) => ({
      ...prev,
      links: (Array.isArray(prev.links) ? prev.links : []).filter((_, i) => i !== index)
    }));
  };

  const certificationsInputValue =
    structuredResume?.certifications && structuredResume.certifications.length
      ? structuredResume.certifications.join('\n')
      : '';

  return (
    <div className="app-shell">
      <header className="nav">
        <div className="nav-title">
          <span>AI ATS Resume Studio</span>
          <span className="badge">Job-ready in minutes</span>
        </div>
        <div className="nav-right">
          Powered by{' '}
          <span style={{ color: '#38bdf8' }}>Groq llama-3.3-70b-versatile</span> + Neon Postgres
        </div>
      </header>

      <main className="main">
        <section className="hero">
          <div>
            <h1 className="hero-heading">
              Turn your resume into an <span className="hero-gradient">ATS magnet</span>.
            </h1>
            <p className="hero-subtitle">
              Paste your resume—or describe what you know—and add the target job description.
              Get an ATS score, a new or optimized resume, skill-gap roadmap, and mock interview questions.
            </p>
            <div className="hero-metrics">
              <div className="metric">
                <strong>ATS-first design</strong>
                Built to pass keyword and structure checks used by modern applicant tracking systems.
              </div>
              <div className="metric">
                <strong>10+ templates</strong>
                Choose from clean, modern layouts tuned for product, engineering, data, and more.
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title-row">
              <div className="card-title">Your resume or experience</div>
              <span className="card-pill">Step 1 of 3</span>
            </div>
            <div className="form-grid">
              <div>
                <div className="field">
                  <label className="field-label">
                    Resume or what you know <span>Paste your CV or describe your skills, experience, education</span>
                  </label>
                  <textarea
                    value={resumeText}
                    onChange={(e) => setResumeText(e.target.value)}
                    placeholder="Paste your resume here — or describe your skills, work experience, education, projects, and background if you don't have a resume yet..."
                  />
                </div>
                <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                  <input
                    type="checkbox"
                    checked={createFromScratch}
                    onChange={(e) => setCreateFromScratch(e.target.checked)}
                  />
                  I don't have a resume yet — create one from my description above
                </label>
                <label className="file-input-label">
                  <input
                    type="file"
                    accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.txt,.md"
                    onChange={handleResumeFile}
                    className="file-input-hidden"
                  />
                  Upload resume
                </label>
              </div>
              <div>
                <div className="field">
                  <label className="field-label">
                    Job description <span>Target role or posting</span>
                  </label>
                  <textarea
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="Paste the job description you want to target..."
                  />
                </div>
                <div className="button-row">
                  <button
                    className="btn btn-primary"
                    onClick={runAnalysis}
                    disabled={loading}
                  >
                    {loading ? 'Analyzing…' : 'Run ATS analysis'}
                  </button>
                  <button
                    className="btn btn-secondary"
                    onClick={generateResume}
                    disabled={loading}
                  >
                    {loading ? 'Generating…' : 'Generate optimized resume'}
                  </button>
                </div>
                {error && (
                  <p style={{ color: '#fca5a5', fontSize: '0.8rem', marginTop: '0.5rem' }}>
                    {error}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="layout-2col">
          <div className="card">
            <div className="card-title-row">
              <div className="card-title">ATS score & skills intelligence</div>
            </div>

            {analysis ? (
              <>
                <div className="ats-score-hero">
                  <div className="ats-score-hero-label">ATS match</div>
                  <div className="ats-score-hero-bar">
                    <div
                      className="ats-score-hero-fill"
                      style={{ '--ats-width': `${atsScore}%` }}
                    />
                    <div className="ats-score-hero-value">{atsScore}%</div>
                  </div>
                </div>

                <div className="ats-bars">
                  <div className="ats-bar">
                    <div className="ats-bar-label">Missing job skills</div>
                    <div className="ats-bar-track">
                      <div
                        className="ats-bar-fill danger"
                        style={{
                          width: `${totalJobSkills ? Math.round((skillsToLearn.length / totalJobSkills) * 100) : 0}%`
                        }}
                      />
                    </div>
                    <div className="ats-bar-value">
                      {skillsToLearn.length}/{totalJobSkills || 0} missing
                    </div>
                  </div>
                </div>

                <div style={{ marginBottom: '0.9rem' }}>
                  <div className="section-title">Skills detected from your resume</div>
                  <div className="pill-row">
                    {(analysis.resumeSkills || []).map((skill) => (
                      <span key={skill} className="pill">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div style={{ marginBottom: '0.9rem' }}>
                  <div className="section-title">Skills required by this job</div>
                  <div className="pill-row">
                    {(analysis.jobSkills || []).map((skill) => (
                      <span key={skill} className="pill">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div style={{ marginBottom: '0.9rem' }}>
                  <div className="section-title">Gaps & skills to add</div>
                  <div className="pill-row">
                    {skillsToLearn.length ? (
                      skillsToLearn.map((skill) => (
                        <span key={skill} className="pill missing">
                          {skill}
                        </span>
                      ))
                    ) : (
                      <span style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
                        No major gaps detected for this role.
                      </span>
                    )}
                  </div>
                </div>

                {skillsToLearn.length > 0 && (
                  <div style={{ marginBottom: '0.9rem' }}>
                    <div className="section-title">Learning time & sources for gaps</div>
                    <ul className="list">
                      {skillsToLearn.map((skill) => {
                        const plan =
                          learningPlanBySkill.find(
                            (p) => p.skill && p.skill.toLowerCase() === skill.toLowerCase()
                          ) || {};
                        const time = plan.recommendedTime || '2–4 weeks (estimate)';
                        const resources = Array.isArray(plan.resources) ? plan.resources : [];
                        return (
                          <li key={skill}>
                            <div>
                              <strong style={{ color: '#fecaca' }}>{skill}</strong>{' '}
                              <span style={{ color: '#9ca3af', fontSize: '0.8rem' }}>
                                · {time}
                              </span>
                            </div>
                            {resources.length > 0 && (
                              <div style={{ marginTop: '0.15rem' }}>
                                <span style={{ fontSize: '0.78rem', color: '#9ca3af' }}>
                                  Sources:{' '}
                                  {resources.map((r, idx) => (
                                    <span key={idx}>
                                      {idx > 0 && ', '}
                                      {r}
                                    </span>
                                  ))}
                                </span>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <div style={{ marginBottom: '0.9rem' }}>
                  <div className="section-title">Suggested resume improvements</div>
                  <ul className="list">
                    {(analysis.improvementSuggestions || []).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div style={{ marginBottom: '0.9rem' }}>
                  <div className="section-title">Roadmap to become hire-ready</div>
                  <div className="roadmap-grid">
                    {(analysis.learningRoadmap || []).map((step, idx) => (
                      <div
                        key={idx}
                        className="roadmap-card"
                        style={{ animationDelay: `${idx * 80}ms` }}
                      >
                        <div className="roadmap-step-index">{idx + 1}</div>
                        <div className="roadmap-card-title">Step {idx + 1}</div>
                        <div className="roadmap-card-sub">{step}</div>
                        {skillsToLearn.length > 0 && idx === 0 && (
                          <div className="roadmap-badge-row">
                            <span className="roadmap-badge">Focus skills:</span>
                            {skillsToLearn.slice(0, 3).map((skill) => (
                              <span key={skill} className="roadmap-badge">
                                {skill}
                              </span>
                            ))}
                            {skillsToLearn.length > 3 && (
                              <span className="roadmap-badge">
                                +{skillsToLearn.length - 3} more
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="section-title">AI mock interview questions</div>
                  <ul className="list">
                    {(analysis.mockInterviewQuestions || []).map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <p style={{ fontSize: '0.85rem', color: '#9ca3af' }}>
                Run an analysis to see ATS score, skills, gaps, roadmap, and mock interview
                questions for your target role.
              </p>
            )}
          </div>

          <div className="card">
            <div className="card-title-row">
              <div className="card-title">Choose template & export PDF</div>
              <span className="badge-ats">Step 2 · ATS-safe layout</span>
            </div>

            <div style={{ marginBottom: '0.9rem' }}>
              <div className="section-title">Pick a resume template</div>
              <div className="templates-grid">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={
                      'template-card' + (selectedTemplate === t.id ? ' selected' : '')
                    }
                    onClick={() => setSelectedTemplate(t.id)}
                  >
                    <div className="template-label">{t.label}</div>
                    <div className="template-style">{t.style}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="button-row">
              <button
                className="btn btn-secondary"
                onClick={generateResume}
                disabled={loading}
              >
                {loading ? 'Refreshing…' : 'Refresh with latest AI resume'}
              </button>
              <button
                className="btn btn-primary"
                onClick={exportPdf}
                disabled={!structuredResume}
              >
                Download PDF resume
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              >
                Edit inputs
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => setShowEditSections((prev) => !prev)}
                disabled={!structuredResume}
              >
                {showEditSections ? 'Hide resume editor' : 'Edit resume sections'}
              </button>
            </div>

            {structuredResume && (
              <div className="field edit-resume-fields" style={{ marginTop: '1rem' }}>
                <label className="field-label">
                  Apply changes to resume <span>e.g. Make summary more technical, add Python to skills</span>
                </label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="refine-input"
                    value={refineInstruction}
                    onChange={(e) => setRefineInstruction(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && applyRefine()}
                    placeholder="Describe changes you want (e.g. shorten summary, add React to skills)..."
                    disabled={refining}
                    style={{ flex: '1', minWidth: '200px' }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={applyRefine}
                    disabled={refining || !refineInstruction.trim()}
                  >
                    {refining ? 'Applying…' : 'Apply changes'}
                  </button>
                </div>
              </div>
            )}

            {structuredResume && showEditSections && (
              <div className="edit-resume-fields" style={{ marginTop: '1rem', marginBottom: '0.5rem' }}>
                <div className="section-title">Fine-tune each section</div>

                <div className="section-title" style={{ marginTop: '1rem', marginBottom: '0.5rem' }}>
                  Contact
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '0.5rem 0.75rem',
                    marginBottom: '1rem'
                  }}
                >
                  <div className="field">
                    <label className="field-label">Name</label>
                    <input
                      type="text"
                      value={personalInfo.name || ''}
                      onChange={(e) => updatePersonalInfo('name', e.target.value)}
                      placeholder="Full name"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">Email</label>
                    <input
                      type="text"
                      value={personalInfo.email || ''}
                      onChange={(e) => updatePersonalInfo('email', e.target.value)}
                      placeholder="email@example.com"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">Phone</label>
                    <input
                      type="text"
                      value={personalInfo.phone || ''}
                      onChange={(e) => updatePersonalInfo('phone', e.target.value)}
                      placeholder="+1 234 567 8900"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">City</label>
                    <input
                      type="text"
                      value={personalInfo.city || ''}
                      onChange={(e) => updatePersonalInfo('city', e.target.value)}
                      placeholder="City"
                    />
                  </div>
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label className="field-label">Country</label>
                    <input
                      type="text"
                      value={personalInfo.country || ''}
                      onChange={(e) => updatePersonalInfo('country', e.target.value)}
                      placeholder="Country"
                    />
                  </div>
                </div>

                <div className="section-title" style={{ marginBottom: '0.5rem' }}>
                  Links (LinkedIn, GitHub, portfolio, etc.)
                </div>
                <div className="field" style={{ marginBottom: '1rem' }}>
                  {(Array.isArray(personalInfo.links) ? personalInfo.links : []).map((link, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 2fr auto',
                        gap: '0.35rem 0.5rem',
                        alignItems: 'center',
                        marginBottom: '0.5rem'
                      }}
                    >
                      <input
                        type="text"
                        value={typeof link === 'object' ? (link.label || '') : ''}
                        onChange={(e) => updateLink(idx, 'label', e.target.value)}
                        placeholder="Label (e.g. LinkedIn)"
                      />
                      <input
                        type="text"
                        value={typeof link === 'object' ? (link.url || '') : link || ''}
                        onChange={(e) => updateLink(idx, 'url', e.target.value)}
                        placeholder="https://..."
                      />
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => removeLink(idx)}
                        style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem' }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={addLink}
                    style={{ marginTop: '0.25rem' }}
                  >
                    + Add link
                  </button>
                </div>

                <div className="field">
                  <label className="field-label">Summary</label>
                  <textarea
                    value={structuredResume.summary || ''}
                    onChange={(e) => handleSummaryChange(e.target.value)}
                    placeholder="Edit your professional summary..."
                    rows={3}
                  />
                </div>
                <div className="field">
                  <label className="field-label">Skills (comma-separated)</label>
                  <textarea
                    value={skillsInputValue}
                    onChange={(e) => handleSkillsChange(e.target.value)}
                    placeholder="React, Node.js, PostgreSQL, ..."
                    rows={2}
                  />
                </div>

                {structuredResume.experience?.length ? (
                  <div className="field">
                    <label className="field-label">Experience</label>
                    {structuredResume.experience.map((exp, idx) => (
                      <div
                        key={idx}
                        style={{
                          border: '1px solid rgba(148,163,184,0.6)',
                          borderRadius: '0.75rem',
                          padding: '0.6rem',
                          marginBottom: '0.6rem'
                        }}
                      >
                        <input
                          type="text"
                          value={exp.title || ''}
                          onChange={(e) =>
                            updateArraySectionItem('experience', idx, 'title', e.target.value)
                          }
                          placeholder="Title"
                          style={{ width: '100%', marginBottom: '0.35rem' }}
                        />
                        <input
                          type="text"
                          value={exp.company || ''}
                          onChange={(e) =>
                            updateArraySectionItem('experience', idx, 'company', e.target.value)
                          }
                          placeholder="Company"
                          style={{ width: '100%', marginBottom: '0.35rem' }}
                        />
                        <input
                          type="text"
                          value={exp.location || ''}
                          onChange={(e) =>
                            updateArraySectionItem('experience', idx, 'location', e.target.value)
                          }
                          placeholder="Location"
                          style={{ width: '100%', marginBottom: '0.35rem' }}
                        />
                        <input
                          type="text"
                          value={exp.startDate || ''}
                          onChange={(e) =>
                            updateArraySectionItem(
                              'experience',
                              idx,
                              'startDate',
                              e.target.value
                            )
                          }
                          placeholder="Start – e.g. Jan 2022"
                          style={{ width: '100%', marginBottom: '0.35rem' }}
                        />
                        <input
                          type="text"
                          value={exp.endDate || ''}
                          onChange={(e) =>
                            updateArraySectionItem('experience', idx, 'endDate', e.target.value)
                          }
                          placeholder="End – e.g. Present"
                          style={{ width: '100%', marginBottom: '0.35rem' }}
                        />
                        <textarea
                          value={(exp.bullets || []).join('\n')}
                          onChange={(e) =>
                            updateBullets('experience', idx, e.target.value)
                          }
                          placeholder="One bullet per line..."
                          rows={3}
                          style={{ width: '100%' }}
                        />
                      </div>
                    ))}
                  </div>
                ) : null}

                {structuredResume.education?.length ? (
                  <div className="field">
                    <label className="field-label">Education</label>
                    {structuredResume.education.map((edu, idx) => (
                      <div
                        key={idx}
                        style={{
                          border: '1px solid rgba(148,163,184,0.6)',
                          borderRadius: '0.75rem',
                          padding: '0.6rem',
                          marginBottom: '0.6rem'
                        }}
                      >
                        <input
                          type="text"
                          value={edu.degree || ''}
                          onChange={(e) =>
                            updateArraySectionItem('education', idx, 'degree', e.target.value)
                          }
                          placeholder="Degree"
                          style={{ width: '100%', marginBottom: '0.35rem' }}
                        />
                        <input
                          type="text"
                          value={edu.school || ''}
                          onChange={(e) =>
                            updateArraySectionItem('education', idx, 'school', e.target.value)
                          }
                          placeholder="School"
                          style={{ width: '100%', marginBottom: '0.35rem' }}
                        />
                        <input
                          type="text"
                          value={edu.location || ''}
                          onChange={(e) =>
                            updateArraySectionItem('education', idx, 'location', e.target.value)
                          }
                          placeholder="Location"
                          style={{ width: '100%', marginBottom: '0.35rem' }}
                        />
                        <input
                          type="text"
                          value={edu.startDate || ''}
                          onChange={(e) =>
                            updateArraySectionItem(
                              'education',
                              idx,
                              'startDate',
                              e.target.value
                            )
                          }
                          placeholder="Start – e.g. 2019"
                          style={{ width: '100%', marginBottom: '0.35rem' }}
                        />
                        <input
                          type="text"
                          value={edu.endDate || ''}
                          onChange={(e) =>
                            updateArraySectionItem('education', idx, 'endDate', e.target.value)
                          }
                          placeholder="End – e.g. 2023"
                          style={{ width: '100%', marginBottom: '0.35rem' }}
                        />
                      </div>
                    ))}
                  </div>
                ) : null}

                {structuredResume.certifications ? (
                  <div className="field">
                    <label className="field-label">Certifications (one per line)</label>
                    <textarea
                      value={certificationsInputValue}
                      onChange={(e) => {
                        const lines =
                          e.target.value
                            .split('\n')
                            .map((l) => l.trim())
                            .filter(Boolean) || [];
                        setStructuredResume((prev) =>
                          prev ? { ...prev, certifications: lines } : prev
                        );
                      }}
                      rows={2}
                    />
                  </div>
                ) : null}
              </div>
            )}

            <div className="resume-preview-wrapper">
              {structuredResume ? (
                <div id="resume-preview" className="resume-page">
                  <div className="resume-header">
                    <div className="resume-name">
                      {personalInfo.name || 'Your Name'}
                    </div>
                    <div style={{ fontSize: '0.78rem', marginTop: '0.15rem' }}>
                      {[personalInfo.city, personalInfo.country].filter(Boolean).join(', ') ||
                        'City, Country'}
                      {' · '}
                      {personalInfo.email || 'Email'}
                      {personalInfo.phone ? ` · ${personalInfo.phone}` : ' · Phone'}
                      {(Array.isArray(personalInfo.links) ? personalInfo.links : []).length > 0
                        ? ` · ${(personalInfo.links || [])
                            .filter((l) => l && (l.url || (typeof l === 'string' && l)))
                            .map((l) =>
                              typeof l === 'object'
                                ? (l.label ? `${l.label}: ${l.url}` : l.url)
                                : l
                            )
                            .join(' · ')}`
                        : ' · LinkedIn / GitHub'}
                    </div>
                  </div>

                  {structuredResume.summary && (
                    <div className="resume-section">
                      <div className="resume-section-title">Professional Summary</div>
                      <p style={{ margin: 0 }}>{structuredResume.summary}</p>
                    </div>
                  )}

                  {structuredResume.skills?.length ? (
                    <div className="resume-section">
                      <div className="resume-section-title">Skills</div>
                      <p style={{ margin: 0 }}>
                        {structuredResume.skills.join(' · ')}
                      </p>
                    </div>
                  ) : null}

                  {structuredResume.experience?.length ? (
                    <div className="resume-section">
                      <div className="resume-section-title">Experience</div>
                      {structuredResume.experience.map((exp, idx) => (
                        <div key={idx} style={{ marginBottom: '0.4rem' }}>
                          <div className="resume-meta-row">
                            <span>
                              {exp.title} · {exp.company}
                            </span>
                            <span>
                              {exp.startDate} – {exp.endDate}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#4b5563' }}>
                            {exp.location}
                          </div>
                          <ul className="resume-list">
                            {(exp.bullets || []).map((b, i) => (
                              <li key={i}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {structuredResume.projects?.length ? (
                    <div className="resume-section">
                      <div className="resume-section-title">Projects</div>
                      {structuredResume.projects.map((p, idx) => (
                        <div key={idx} style={{ marginBottom: '0.4rem' }}>
                          <div className="resume-meta-row">
                            <span>{p.name}</span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#4b5563' }}>
                            {p.description}
                          </div>
                          <ul className="resume-list">
                            {(p.bullets || []).map((b, i) => (
                              <li key={i}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {structuredResume.education?.length ? (
                    <div className="resume-section">
                      <div className="resume-section-title">Education</div>
                      {structuredResume.education.map((e, idx) => (
                        <div key={idx} style={{ marginBottom: '0.3rem' }}>
                          <div className="resume-meta-row">
                            <span>{e.degree}</span>
                            <span>
                              {e.startDate} – {e.endDate}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#4b5563' }}>
                            {e.school} · {e.location}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {structuredResume.certifications?.length ? (
                    <div className="resume-section">
                      <div className="resume-section-title">Certifications</div>
                      <ul className="resume-list">
                        {structuredResume.certifications.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
                  Generate an optimized resume to see a live preview. You can then switch
                  templates and download a PDF that is safe for ATS.
                </p>
              )}
            </div>
          </div>

          <div className="card" style={{ marginTop: '1.5rem' }}>
            <div className="card-title-row">
              <div className="card-title">AI Interview Platform</div>
              <span className="badge-ats">Step 3 · Get scored for the role</span>
            </div>
            <p style={{ fontSize: '0.85rem', color: '#9ca3af', marginBottom: '1rem' }}>
              Answer interview questions tailored to your target job. Submit to receive an overall score (0–100) and feedback per answer.
            </p>

            {interviewQuestions.length === 0 ? (
              <div>
                <div className="field edit-resume-fields" style={{ marginBottom: '1rem' }}>
                  <label className="field-label">
                    Focus on specific skills <span>(optional)</span>
                  </label>
                  <textarea
                    value={interviewSkillFocus}
                    onChange={(e) => setInterviewSkillFocus(e.target.value)}
                    placeholder="e.g. React, system design, leadership, Python, SQL..."
                    rows={2}
                    style={{ width: '100%', resize: 'vertical' }}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={startInterview}
                  disabled={interviewLoading || !jobDescription.trim()}
                >
                  {interviewLoading ? 'Loading questions…' : 'Start AI Interview'}
                </button>
                {!jobDescription.trim() && (
                  <span style={{ marginLeft: '0.5rem', fontSize: '0.8rem', color: '#9ca3af' }}>
                    Paste the job description above first.
                  </span>
                )}
              </div>
            ) : (
              <>
                <div className="field edit-resume-fields" style={{ marginBottom: '1rem' }}>
                  {(interviewQuestions || []).map((q, idx) => (
                    <div
                      key={idx}
                      style={{
                        marginBottom: '1rem',
                        padding: '0.75rem',
                        borderRadius: '0.75rem',
                        border: '1px solid rgba(148,163,184,0.5)',
                        background: 'rgba(15,23,42,0.5)'
                      }}
                    >
                      <label className="field-label" style={{ display: 'block', marginBottom: '0.35rem' }}>
                        Question {idx + 1}
                      </label>
                      <p style={{ margin: '0 0 0.5rem 0', fontSize: '0.9rem' }}>{q}</p>
                      <textarea
                        value={interviewAnswers[idx] || ''}
                        onChange={(e) => setInterviewAnswer(idx, e.target.value)}
                        placeholder="Type your answer..."
                        rows={3}
                        style={{ width: '100%', resize: 'vertical' }}
                      />
                    </div>
                  ))}
                </div>
                <div className="button-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={submitInterviewForScore}
                    disabled={interviewScoring}
                  >
                    {interviewScoring ? 'Evaluating…' : 'Submit for score'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={resetInterview}
                    disabled={interviewScoring}
                  >
                    Start over
                  </button>
                </div>
              </>
            )}

            {interviewResult && (
              <div
                style={{
                  marginTop: '1.5rem',
                  padding: '1rem',
                  borderRadius: '0.75rem',
                  border: '1px solid rgba(56,189,248,0.4)',
                  background: 'rgba(15,23,42,0.8)'
                }}
              >
                <div className="section-title">Interview score</div>
                <div
                  style={{
                    fontSize: '2.5rem',
                    fontWeight: 700,
                    color: interviewResult.overallScore >= 70 ? '#4ade80' : interviewResult.overallScore >= 50 ? '#fbbf24' : '#f87171',
                    marginBottom: '0.5rem'
                  }}
                >
                  {Math.round(interviewResult.overallScore ?? 0)}/100
                </div>
                {interviewResult.summaryFeedback && (
                  <p style={{ fontSize: '0.9rem', color: '#e5e7eb', marginBottom: '1rem' }}>
                    {interviewResult.summaryFeedback}
                  </p>
                )}
                {(interviewResult.breakdown || []).length > 0 && (
                  <div style={{ marginTop: '1rem' }}>
                    <div className="section-title" style={{ marginBottom: '0.5rem' }}>Per-question feedback</div>
                    {(interviewResult.breakdown || []).map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          marginBottom: '0.75rem',
                          padding: '0.6rem',
                          borderRadius: '0.5rem',
                          background: 'rgba(0,0,0,0.2)',
                          borderLeft: '3px solid rgba(56,189,248,0.6)'
                        }}
                      >
                        <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>{item.question}</div>
                        <div style={{ fontSize: '0.78rem', color: '#9ca3af', marginBottom: '0.25rem' }}>Your answer: {item.answer || '(none)'}</div>
                        <div style={{ fontSize: '0.8rem' }}>
                          <strong style={{ color: '#38bdf8' }}>Score: {item.score ?? '—'}/100</strong>
                          {item.feedback && ` · ${item.feedback}`}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="footer">
        Built with React, Express, Neon Postgres, and OpenAI. Customize prompts, templates, and
        styling to match your personal brand.
      </footer>
    </div>
  );
}

export default App;
