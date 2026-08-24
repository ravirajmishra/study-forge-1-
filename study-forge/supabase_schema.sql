-- StudyForge Database Schema
-- Run this in Supabase SQL Editor

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ─── Documents ───────────────────────────────────────────────────────────────
create table if not exists documents (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  subject text default 'General',
  exam_type text default 'General Learning',
  total_pages integer default 0,
  total_chunks integer default 0,
  chunks_json text,  -- stores serialized chunk array
  source_type text default 'pdf',  -- 'pdf' | 'text'
  status text default 'ready',  -- 'processing' | 'ready' | 'in_progress' | 'mastered'
  created_at timestamptz default now()
);

alter table documents enable row level security;
create policy "Users can CRUD own documents"
  on documents for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ─── Topics ──────────────────────────────────────────────────────────────────
create table if not exists topics (
  id uuid primary key default uuid_generate_v4(),
  document_id uuid references documents(id) on delete cascade not null,
  title text not null,
  page_start integer,
  page_end integer,
  keywords text[] default '{}',
  estimated_difficulty text default 'medium',
  order_index integer default 0,
  status text default 'not_started',  -- 'not_started' | 'in_progress' | 'mastered'
  mastery_score integer default 0,
  created_at timestamptz default now()
);

alter table topics enable row level security;
create policy "Users can CRUD own topics via documents"
  on topics for all
  using (
    exists (
      select 1 from documents d
      where d.id = topics.document_id
      and d.user_id = auth.uid()
    )
  );

-- ─── Questions ───────────────────────────────────────────────────────────────
create table if not exists questions (
  id uuid primary key default uuid_generate_v4(),
  topic_id uuid references topics(id) on delete cascade not null,
  tier text not null,  -- 'tier1' | 'tier2' | 'tier3'
  type text not null,  -- 'mcq' | 'truefalse' | 'shortanswer' | 'feynman'
  question text not null,
  options text[],
  correct_answer text,
  explanation text,
  source_page integer,
  source_excerpt text,
  difficulty text default 'medium',
  common_mistakes text,
  created_at timestamptz default now()
);

alter table questions enable row level security;
create policy "Users can read questions for own topics"
  on questions for all
  using (
    exists (
      select 1 from topics t
      join documents d on d.id = t.document_id
      where t.id = questions.topic_id
      and d.user_id = auth.uid()
    )
  );

-- ─── Test Results ─────────────────────────────────────────────────────────────
create table if not exists test_results (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  topic_id uuid references topics(id) on delete cascade not null,
  tier text not null,
  score integer not null,
  silly_mistakes integer default 0,
  answers_json text,  -- serialized answers with feedback
  taken_at timestamptz default now()
);

alter table test_results enable row level security;
create policy "Users can CRUD own test results"
  on test_results for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ─── Revision Schedule ────────────────────────────────────────────────────────
create table if not exists revision_schedule (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  topic_id uuid references topics(id) on delete cascade not null,
  next_revision_date date not null,
  interval_days integer default 1,
  attempt_number integer default 1,
  created_at timestamptz default now(),
  unique(user_id, topic_id)
);

alter table revision_schedule enable row level security;
create policy "Users can CRUD own revision schedule"
  on revision_schedule for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ─── Indexes for performance ──────────────────────────────────────────────────
create index if not exists idx_documents_user_id on documents(user_id);
create index if not exists idx_topics_document_id on topics(document_id);
create index if not exists idx_questions_topic_id on questions(topic_id);
create index if not exists idx_test_results_user_id on test_results(user_id);
create index if not exists idx_test_results_topic_id on test_results(topic_id);
create index if not exists idx_revision_schedule_user_date on revision_schedule(user_id, next_revision_date);
