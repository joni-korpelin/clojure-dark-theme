(ns book)

(def title-and-year "%s (%d)")

(defn format-entry
  "Format a book's title and publication year for a reading list."
  [^String pattern {:book/keys [title] :keys [year]}]
  (format pattern title year))

(comment
  (def ^:private favorites
    [{:book/title "A Wizard of Earthsea" :year 1968}
     {:book/title "The Dispossessed" :year 1974}])

  (->> favorites
       (sort-by :year)
       (map (partial format-entry title-and-year)))

  (some-> favorites first :book/title)
  (some-> nil :book/title))
