-- name: books-by-author
-- Books by the given authors, newest first.
-- Parameters such as :author-ids are plain text here.
select b.id, b.title
from books b
where b.author_id in (:author-ids)
  and b.added_at::date > :since::date
-- An ordinary comment inside the query
order by b.year desc;

-- jeesql options
-- name: count-books
-- single?: true
-- Number of books in the library
select count(*) from books where available = :available?;

-- name: add-book<!
-- return-keys: ["ID"]
insert into books (title, note) values (:title, 'not a :param');

-- name: stream-books
-- fetch-size: 100
-- row-fn: parse-book
-- default-parameters: {:min-year 1900}
select * from books where year >= :min-year;

-- yesql metadata
-- name: delete-book!
-- info-audit: {:level :high}
delete from books where id = :id;

-- An ordinary comment about the name: it stays a comment
