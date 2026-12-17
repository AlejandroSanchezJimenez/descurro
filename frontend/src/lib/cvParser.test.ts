import { describe, expect, it } from 'vitest';
import {
  detectLanguage,
  detectModality,
  detectSeniority,
  extractSkills,
  extractYearsOfExperience,
  formatExperienceBadge,
  isAboveUserLevel,
} from './cvParser';

describe('cvParser', () => {
  it('detects Mid seniority for 2 years CV even when containing "empleados" (no false "lead" match)', () => {
    const cv =
      'Fullstack Developer con 2 años de experiencia profesional en React, TypeScript y Node.js. Utilizada por más de 50 empresas cliente y sus empleados.';
    expect(extractYearsOfExperience(cv)).toBe(2);
    expect(detectSeniority(cv)).toBe('mid');
  });

  it('detects Senior when explicit Senior / Tech Lead or >= 5 years', () => {
    expect(detectSeniority('Senior Frontend Engineer with React')).toBe('senior');
    expect(detectSeniority('Tech Lead managing 3 squads')).toBe('senior');
    expect(detectSeniority('Desarrollador con 6 años de experiencia')).toBe('senior');
  });

  it('detects Junior for 0-1 years or prácticas', () => {
    expect(detectSeniority('Desarrollador Junior React 1 año de experiencia')).toBe('junior');
  });

  it('extracts minimum experience badge from ranges and keywords', () => {
    expect(formatExperienceBadge('Frontend Dev', 'Se requieren 3-5 años de experiencia')).toBe(
      '3–5 años exp.'
    );
    expect(formatExperienceBadge('React Engineer', 'Minimum 2+ years in TypeScript')).toBe(
      'Mín. 2 años exp.'
    );
    expect(formatExperienceBadge('Senior Java Architect', 'Microservicios')).toBe(
      'Senior (+5 años)'
    );
    expect(formatExperienceBadge('Junior Web Developer', 'Formación a cargo')).toBe(
      'Junior (0–1 año)'
    );
  });

  it('detects language and modality accurately (including filtering out Dutch/German)', () => {
    expect(detectLanguage('Buscamos desarrollador con experiencia en React para trabajo remoto')).toBe(
      'es'
    );
    expect(detectLanguage('We are looking for a Frontend Engineer with React experience')).toBe(
      'en'
    );
    expect(
      detectLanguage('Wij zoeken een React ontwikkelaar met jaren ervaring voor het team van ons bedrijf')
    ).toBe('other');
    expect(
      detectLanguage('Wir suchen einen Entwickler mit Erfahrung und Kenntnisse für unser Team')
    ).toBe('other');
    expect(detectModality('Madrid (Remoto)', 'Fullstack')).toBe('remote');
    expect(detectModality('Berlin', 'On-site office role')).toBe('onsite');
  });

  it('blocks Senior / 8+ year jobs when CV is Mid (2 years)', () => {
    const midCv = {
      raw_text: 'Fullstack Developer con 2 años de experiencia profesional en React y TypeScript.',
      seniority: 'mid',
    };
    expect(
      isAboveUserLevel('Staff React Engineer', 'We require 8+ years of experience', midCv)
    ).toBe(true);
    expect(
      isAboveUserLevel('Frontend Developer', 'At least 8 years of experience with React', midCv)
    ).toBe(true);
    expect(
      isAboveUserLevel('Fullstack Developer (React)', 'Buscamos 2 años de experiencia', midCv)
    ).toBe(false);
  });

  it('extracts skills including synonyms without English-word false positives', () => {
    const skills = extractSkills('Stack: React, Next.js, TypeScript, Tailwind, PostgreSQL, Docker');
    expect(skills).toEqual(
      expect.arrayContaining(['React', 'Next.js', 'TypeScript', 'Tailwind CSS', 'SQL', 'Docker'])
    );

    const supportText = 'Support specialist who can react quickly and express ideas clearly';
    expect(extractSkills(supportText)).not.toContain('React');
    expect(extractSkills(supportText)).not.toContain('Express');
  });
});
