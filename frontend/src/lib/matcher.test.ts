import { describe, expect, it } from 'vitest';
import { parseCvText } from './cvParser';
import { scoreJobAgainstCv } from './matcher';

describe('scoreJobAgainstCv', () => {
  const midReactCv = {
    filename: 'cv.txt',
    ...parseCvText(
      'Fullstack Developer con 2 años de experiencia en React, Next.js, TypeScript, Node.js, Express, MySQL, MongoDB y Git.'
    ),
    updated_at: '2026-12-17T00:00:00Z',
  };

  it('scores a matching Mid React offer higher than a Senior +5y offer with same stack', () => {
    const midOffer = scoreJobAgainstCv(
      {
        title: 'Fullstack Developer (React + TypeScript)',
        description: 'Buscamos perfil con 2 años de experiencia en React, TypeScript y Node.js.',
      },
      midReactCv
    );

    const seniorOffer = scoreJobAgainstCv(
      {
        title: 'Senior Frontend Engineer — React',
        description: 'We need a Senior engineer with 6+ years of experience in React and TypeScript.',
      },
      midReactCv
    );

    expect(midOffer.match_score).toBeGreaterThan(seniorOffer.match_score);
    expect(seniorOffer.match_summary).toContain('Senior');
  });

  it('lists matched and missing skills clearly', () => {
    const result = scoreJobAgainstCv(
      {
        title: 'Frontend React + Kubernetes',
        description: 'Stack: React, TypeScript, Kubernetes, AWS.',
      },
      midReactCv
    );

    expect(result.matched_skills).toEqual(expect.arrayContaining(['React', 'TypeScript']));
    expect(result.missing_skills).toEqual(expect.arrayContaining(['Kubernetes', 'AWS']));
  });

  it('penalizes unrelated roles (DevOps / Java) compared to Fullstack React', () => {
    const fullstackReact = scoreJobAgainstCv(
      {
        title: 'Fullstack Developer (React + Next.js + Node.js)',
        description: '2 años de experiencia con React, Next.js, TypeScript, Node.js, Express y MySQL.',
      },
      midReactCv
    );

    const devopsRole = scoreJobAgainstCv(
      {
        title: 'DevOps / SRE Engineer',
        description: 'Kubernetes, Terraform, AWS, Helm, CI/CD, Git, Linux.',
      },
      midReactCv
    );

    const javaRole = scoreJobAgainstCv(
      {
        title: 'Java Spring Boot Developer',
        description: 'Java 21, Spring Boot, Oracle SQL, Git, Docker.',
      },
      midReactCv
    );

    expect(fullstackReact.match_score).toBeGreaterThanOrEqual(75);
    expect(devopsRole.match_score).toBeLessThan(40);
    expect(javaRole.match_score).toBeLessThan(45);
  });
});
