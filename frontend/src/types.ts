export interface CvProfile {
  filename: string;
  raw_text: string;
  skills: string[];
  keywords: string[];
  seniority: 'junior' | 'mid' | 'senior' | string;
  summary: string;
  updated_at: string;
}

export interface JobOffer {
  id: number;
  external_id: string;
  source: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  description: string;
  url: string;
  published_at: string;
  match_score: number;
  matched_skills: string[];
  missing_skills: string[];
  match_summary: string;
  status: 'pending' | 'saved' | 'discarded' | 'applied' | 'interview' | 'offer';
  notes?: string;
  swiped_at: string | null;
  created_at: string;
}

export interface JobStats {
  pending: number;
  saved: number;
  discarded: number;
  applied: number;
  interview: number;
  offer: number;
}

export interface AppSettings {
  adzuna_app_id: string;
  adzuna_app_key_configured: boolean;
  adzuna_country: string;
}

export interface CompanyReview {
  companyKey: string;
  companyName: string;
  rating: number | null;
  salaryRange: string;
  pros: string;
  cons: string;
  verdict: 'top' | 'neutral' | 'avoid';
  updatedAt: string;
}
