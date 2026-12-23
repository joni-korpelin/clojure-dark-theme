-- A small reading list database (PostgreSQL)
create table authors (
  id    uuid primary key default gen_random_uuid(),
  name  text not null unique
);

create table books (
  id         uuid primary key default gen_random_uuid(),
  author_id  uuid not null references authors(id) on delete cascade,
  title      text not null check (length(title) between 1 and 200),
  year       integer,
  tags       jsonb not null default '[]'
);

create table readings (
  id           bigint generated always as identity primary key,
  book_id      uuid not null references books(id),
  rating       smallint check (rating between 1 and 5),
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  abandoned    boolean not null default false
);

create index readings_finished_idx on readings (book_id, finished_at) where abandoned = false;

-- The three best rated books of each decade
with rated as (
  select b.id, b.title, b.year / 10 * 10 as decade,
         avg(r.rating) as rating,
         count(*) filter (where r.finished_at is not null) as times_read
  from books b
  join readings r on r.book_id = b.id
  where not r.abandoned
  group by b.id
),
ranked as (
  select *, row_number() over (partition by decade order by rating desc, title) as place
  from rated
)
select decade, place, title, round(rating, 1) as rating
from ranked
where place <= 3 and times_read > 0
order by decade desc, place;

/* Books finished per month, compared with the month before */
with recursive months as (
  select date_trunc('month', min(finished_at)) as month from readings
  union all
  select month + interval '1 month' from months where month < now() - interval '1 month'
),
activity as (
  select m.month, count(r.id) as finished,
         lag(count(r.id), 1, 0) over (order by m.month) as previous
  from months m
  left join readings r on date_trunc('month', r.finished_at) = m.month
  group by m.month
)
select to_char(month, 'YYYY-MM') as month, finished,
       case
         when finished = 0 then 'break'
         when finished > previous then 'faster'
         else 'steady'
       end as pace
from activity;

-- Each author with their latest finished book, or null when nothing is finished
select a.name, latest.title, latest.finished_at::date as finished_on,
       coalesce(latest.tags ->> 0, 'untagged') as first_tag
from public.authors a
left join lateral (
  select b.title, b.tags, r.finished_at
  from books b
  join readings r on r.book_id = b.id
  where b.author_id = a.id and r.finished_at is not null
  order by r.finished_at desc
  limit 1
) latest on true
where exists (select 1 from books b where b.author_id = a.id and b.title ilike '%dark%');

-- Add a book, or update its year when the id already exists
insert into books as b (id, author_id, title, year)
values ($1, $2, 'The Left Hand of Darkness', 1969)
on conflict (id) do update
  set year = excluded.year
  where b.year is distinct from excluded.year
returning b.id, b.title;
