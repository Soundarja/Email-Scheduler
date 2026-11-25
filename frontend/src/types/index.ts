export interface User {
  id: number;
  email: string;
  name: string | null;
  avatar: string | null;
}

export interface Sender {
  id: number;
  email: string;
  hourly_limit: number | null;
}

export type EmailStatus = "scheduled" | "processing" | "sent" | "failed";

export interface Email {
  id: string;
  to_email: string;
  subject: string;
  body_html: string;
  scheduled_at: string;
  sent_at: string | null;
  status: EmailStatus;
  error: string | null;
  preview_url: string | null;
  starred: boolean;
  sender_email?: string;
}

export interface Counts {
  scheduled: number;
  sent: number;
}

export interface SlackStatus {
  connected: boolean;
  team_name?: string | null;
  channel_name?: string | null;
}

export interface ScheduleResponse {
  scheduled: number;
  firstAt: string;
  lastAt: string;
}