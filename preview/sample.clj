(ns sample
  (:require [book]
            [clojure.string :as str]))

(def books
  [{:book/title "The Left Hand of Darkness" :year 1969 :read? true}
   {:book/title "The Dispossessed" :year 1974 :read? false}])

(defn reading-list [books]
  (let [unread (remove :read? books)]
    (when (seq unread)
      (str/join ", "
                (for [entry unread]
                  (book/format-entry book/title-and-year entry))))))

;; Try changing the keywords, strings, or nested forms.
(reading-list books)
