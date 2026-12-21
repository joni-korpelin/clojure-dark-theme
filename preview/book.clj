(ns book)

(def title-and-year "%s (%d)")

(defn format-entry [pattern {:book/keys [title] :keys [year]}]
  (format pattern title year))
