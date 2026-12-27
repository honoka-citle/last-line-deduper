# Strategy

Walk the input bytes backwards once, hashing each line as its bytes pass
(the hash runs over the reversed line, so it is not one of the usual
forward 32-bit hashes the tests plant collisions for). A custom
open-addressing table remembers lines already met from the end — that
is, lines whose last occurrence has been seen. Short lines (up to six
bytes) are stored packed into one exact number, so recognizing a repeat
is a single numeric comparison; longer lines store their offset and are
compared byte for byte on a hash-and-length match, so equality is always
exact, never hash-only.

Lines met for the first time on this backward walk are exactly the kept
copies. Their spans are collected, then compacted to the front of the
same buffer in forward order and written out. The table is sized from a
sample of the file and grows if the estimate is far off.
