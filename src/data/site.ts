export const site = {
  name: 'Abdelhakim Gtat',
  shortName: 'Hakim',
  role: 'Computer engineering graduate',
  focus: ['IT support', 'data', 'automation', 'embedded'],
  location: 'Ottawa, ON',
  email: 'ah.gtat@gmail.com',
  github: 'https://github.com/HakimGtat',
  linkedin: 'https://www.linkedin.com/in/hakimgtat',
  // The resume in public/. A new one needs a new file name (see CLAUDE.md, Deploy); the link hides itself if the file is missing.
  resumePath: '/Hakim-Gtat-resume-2026-12-31.pdf',
  description:
    'Abdelhakim Gtat, computer engineering graduate in Ottawa. I automate the boring parts: support tasks, data clean-up and reporting. Open to IT support, data, automation and embedded roles.',
  certifications: [
    { name: 'Microsoft Certified: Azure Fundamentals (AZ-900)', status: 'earned' },
    { name: 'Azure Developer Associate (AZ-204)', status: 'in progress' },
  ],
} as const;
