import type { CvProfile } from '../types';
import {
  PERIPHERAL_SKILLS,
  STOPWORDS,
  detectRoleFamily,
  detectSeniority,
  extractCoreSkills,
  extractSkills,
  extractYearsOfExperience,
  type RoleFamily,
} from './cvParser';

function tokenize(text: string): string[] {
  const tokens = text.toLowerCase().match(/[a-záéíóúñ0-9+.#]{2,}/gi) ?? [];
  return tokens.filter((t) => !STOPWORDS.has(t));
}

function cosineSimilarity(textA: string, textB: string): number {
  const tokensA = tokenize(textA);
  const tokensB = tokenize(textB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const tfA = new Map<string, number>();
  const tfB = new Map<string, number>();
  for (const t of tokensA) tfA.set(t, (tfA.get(t) ?? 0) + 1);
  for (const t of tokensB) tfB.set(t, (tfB.get(t) ?? 0) + 1);

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of tfA.entries()) {
    normA += v * v;
    if (tfB.has(k)) dot += v * (tfB.get(k) ?? 0);
  }
  for (const v of tfB.values()) normB += v * v;

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function evaluateRoleAlignment(cvRole: RoleFamily, jobRole: RoleFamily): {
  delta: number;
  note: string;
} {
  if (cvRole === 'general' || jobRole === 'general') {
    return { delta: 0, note: '' };
  }
  if (cvRole === jobRole) {
    return { delta: 8, note: '' };
  }
  const webRoles = new Set<RoleFamily>(['fullstack', 'frontend', 'backend']);
  if (cvRole === 'fullstack' && webRoles.has(jobRole)) {
    return { delta: 6, note: '' };
  }
  if (webRoles.has(cvRole) && jobRole === 'fullstack') {
    return { delta: 4, note: '' };
  }
  if (webRoles.has(cvRole) && webRoles.has(jobRole)) {
    return { delta: -4, note: '' };
  }
  return {
    delta: -22,
    note: `Rol distinto (${jobRole.toUpperCase()} vs tu perfil ${cvRole.toUpperCase()}).`,
  };
}

export function scoreJobAgainstCv(
  job: { title: string; description: string },
  cvProfile: CvProfile | null
) {
  const jobText = `${job.title} ${job.title} ${job.description}`;
  const jobSkills = extractSkills(jobText);

  if (!cvProfile || !cvProfile.raw_text) {
    return {
      match_score: 50,
      matched_skills: [],
      missing_skills: jobSkills.slice(0, 5),
      match_summary: 'Sube tu CV para calcular una afinidad real con esta oferta.',
    };
  }

  const cvSkills = new Set(cvProfile.skills);
  const coreSkills = new Set(extractCoreSkills(cvProfile.raw_text));
  const matchedSkills = jobSkills.filter((s) => cvSkills.has(s));
  const missingSkills = jobSkills.filter((s) => !cvSkills.has(s));

  // 1. Weighted skill score (0..60)
  let skillScore = 18;
  if (jobSkills.length > 0) {
    let earnedWeight = 0;
    let totalWeight = 0;
    for (const s of jobSkills) {
      const weight = coreSkills.has(s) ? 2.5 : PERIPHERAL_SKILLS.has(s) ? 0.6 : 1.5;
      totalWeight += weight;
      if (cvSkills.has(s)) {
        earnedWeight += weight;
      }
    }
    skillScore = totalWeight > 0 ? (earnedWeight / totalWeight) * 60 : 18;
  }

  // 2. Title stack gate: penalize if job title names a primary stack you don't have
  const titleCoreMissing = extractSkills(job.title).filter(
    (s) => !PERIPHERAL_SKILLS.has(s) && !cvSkills.has(s)
  );
  const titlePenalty = titleCoreMissing.length > 0 ? -24 : 0;

  // 3. Textual cosine similarity (0..22)
  const sim = cosineSimilarity(cvProfile.raw_text, jobText);
  const simScore = Math.min(sim * 55, 22);

  // 4. Role family alignment (-22..+8)
  const cvRole = detectRoleFamily(cvProfile.raw_text);
  const jobRole = detectRoleFamily(job.title);
  const roleEval = evaluateRoleAlignment(cvRole, jobRole);

  // 5. Seniority & experience alignment (-28..+10)
  const cvSen = cvProfile.seniority || 'mid';
  const jobSen = detectSeniority(jobText);
  const cvYears = extractYearsOfExperience(cvProfile.raw_text);
  const jobYears = extractYearsOfExperience(jobText);

  let seniorityScore = 10;
  let seniorityNote = '';

  if (cvSen === 'junior' && jobSen === 'senior') {
    seniorityScore = -28;
    seniorityNote = 'Pide perfil Senior y tu CV figura como Junior.';
  } else if (cvSen === 'mid' && jobSen === 'senior') {
    seniorityScore = -22;
    seniorityNote = jobYears
      ? `Pide perfil Senior (~${jobYears} años) y tu CV tiene ${cvYears ?? 2}.`
      : 'Pide perfil Senior (por encima de tu experiencia actual).';
  } else if (cvSen === 'senior' && jobSen === 'junior') {
    seniorityScore = 2;
    seniorityNote = 'Oferta Junior (por debajo de tu seniority).';
  } else if (cvYears !== null && jobYears !== null && jobYears > cvYears + 2) {
    seniorityScore = -18;
    seniorityNote = `Pide mín. ${jobYears} años (tú tienes ${cvYears}).`;
  } else if (jobYears !== null) {
    seniorityNote = `Pide ~${jobYears} años de exp.`;
  }

  const total = skillScore + titlePenalty + simScore + roleEval.delta + seniorityScore;
  const rawScore = Math.round(Math.max(5, Math.min(99, total)));

  const reasons: string[] = [];
  if (matchedSkills.length > 0) {
    reasons.push(`Encajas en ${matchedSkills.slice(0, 4).join(', ')}`);
  }
  if (titleCoreMissing.length > 0) {
    reasons.push(`Título pide ${titleCoreMissing.slice(0, 2).join(', ')}`);
  } else if (missingSkills.length > 0) {
    reasons.push(`Te piden ${missingSkills.slice(0, 3).join(', ')}`);
  }
  if (roleEval.note) reasons.push(roleEval.note);
  if (seniorityNote) reasons.push(seniorityNote);
  if (reasons.length === 0) reasons.push('Afinidad general por palabras clave del puesto.');

  return {
    match_score: rawScore,
    matched_skills: matchedSkills,
    missing_skills: missingSkills,
    match_summary: reasons.join(' · '),
  };
}
