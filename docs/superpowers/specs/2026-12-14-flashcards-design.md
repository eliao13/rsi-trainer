# Flashcards mode — design

## Why
The main game is an exam question: make the call, replay the trade, review. That takes minutes per
trade. Flashcards are for fast recognition: many quick looks at RSI Trader's entries, one call each,
so reading the setup becomes automatic before using it in the full replay.

## What the player sees
- A **Flashcards** button in the header (key **F**) opens a full-screen deck of 20 cards.
- **Front:** the 5-minute chart at his entry (TRAMA, VWAP, RSI bands; 15 min toggle), the 4h and
  daily RSI bias, and the question: size (**D**aytrade / **L**otto, where he labelled it) and side
  (**C**alls / **P**uts). **K** skips a card without scoring it.
- **Flip:** the chart shows the whole trade; what he took vs what you said; how it went (his first
  trim if he posted one, the best the option reached, where it closed); his reasons, from the same
  lesson lines the review uses. **Enter / Space / N** goes to the next card.
- **End:** score out of 20, side and size totals, mistakes pile added / cleared, the deck as cells,
  and "Another 20" (Enter) or "Close" (Esc).
- A progress strip shows card n of 20, a cell per card and the current streak.

## Rules
- Cards come from trades matching the Ticker, Setup, Entry time and Year filters (Show is ignored).
  Trades you haven't answered come first; mistakes-pile trades that are due are mixed in at the same
  25% share as normal practice. No trade repeats within a deck.
- A card is right when side matches and, where he labelled it, size matches (same as the pile).
- Misses go on the same mistakes pile; right answers on pile trades move them toward clearing.
- A card answer is saved to History only for trades you have never answered (marked as a
  flashcard, with no exit); an existing answer from the full game is never overwritten.

## Approaches
1. **Separate full-screen mode with its own small state (picked).** Keeps the main round logic
   untouched; reuses Chart, the pile and the lesson lines.
2. Fold it into the main round as a "skip the replay" option. Less code, but tangles the round state
   machine and sessions.
3. Static image cards. Fastest to load but no TRAMA/VWAP toggles and needs pre-rendered images.

## Non-goals
No timer, no exit practice, no new data.
