-- :name books-by-author :? :*
-- :doc Books by the given authors, newest first
select :i*:cols
from books b
join authors a on a.id = b.author_id
where a.id in (:v*:author-ids)
  and b.year >= :filter.min-year
  and b.added_at::date > :since::date
--~ (when (:title params) "and b.title ilike :title")
order by :i:sort-column desc
limit :limit;

/* :name add-books! :! :n */
/* :doc Insert many books at once */
insert into books (id, author_id, title)
values :t*:books
on conflict (id) do nothing;

-- :snip title-filter
where title = :book/title and note <> 'not a :param'

-- :name find-books :?
-- :require [clojure.string :as str]
select
/*~ (if (seq (:cols params)) */
  :i*:cols
/*~*/
  *
/*~ ) ~*/
from :i:table
/*~
(when-let [tags (:tags params)]
  (str "where tag in (" (str/join ", " (map name tags)) ")"))
~*/
:snip:order-by;

  -- :name indented-query :!
delete from books where id = :id;

-- An ordinary comment about :name stays a comment
