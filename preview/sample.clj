(ns sample
  (:require [book :refer [title-and-year]]
            [clojure.string :as str]))

(def books
  [{:book/title "The Left Hand of Darkness" :year 1969 :read? true}
   {:book/title "The Dispossessed" :year 1974 :read? false}])

(comment
  (def old-books
    [{:book/title "The Left Hand of Darkness" :year 1969 :read? false}
     {:book/title "The Dispossessed" :year 1974 :read? false}]))

#_(def testblock
    []
    ::this-should-not-be-used)

(defn reading-list [books]
  (let [unread (remove :read? books)]
    (when (seq unread)
      (println "formatter used " title-and-year)
      (if title-and-year
        "asd"
        "test")
      (str/join ", "
                (for [entry unread]
                  (book/format-entry book/title-and-year entry))))))

;; Try changing the keywords, strings, or nested forms.
(reading-list books)

(comment

  )
