---
title: The reading queue
author_filter: Ursula K. Le Guin
tags: [fiction, reading-list]
include_read: false
---

# The reading queue

I finished *The Left Hand of Darkness* last week. That leaves **one unread book**
on my shelf. Can the [reading list](sample.clj) tell me which one?

| Title | Year | Status |
| --- | ---: | --- |
| ~~The Left Hand of Darkness~~ | 1969 | Read |
| The Dispossessed | 1974 | Unread |

> **Next up** is ***The Dispossessed***. What would change if I marked both
> books as read?

## Pick the next book

- Skip entries where `:read?` is `true`.
- Choose the earliest publication year among the remaining books.
- Use the [book formatter][formatter] to pair `:book/title` with `:year`.

```clojure
(require 'book)

(def books
  [{:book/title "The Left Hand of Darkness" :year 1969 :read? true}
   {:book/title "The Dispossessed" :year 1974 :read? false}])

(defn next-book [shelf]
  (some->> shelf
           (remove :read?)
           (sort-by :year)
           first
           (book/format-entry book/title-and-year)))

(next-book books)
;; => "The Dispossessed (1974)"
```

### Try a different shelf

1. Mark both books as unread and check which title comes first.
2. Mark both as read and check that the result is `nil`.

```clojure
(next-book (map #(assoc % :read? false) books))
;; => "The Left Hand of Darkness (1969)"

(next-book (map #(assoc % :read? true) books))
;; => nil
```

[formatter]: book.clj "Format a title and publication year"
