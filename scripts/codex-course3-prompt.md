You are advising on the curriculum of an interactive ML-teaching web app for ABSOLUTE beginners. Give a sharp, ranked recommendation — not a survey.

# The product "The Hello World of ML" (author: Dahab)
Brilliant.org-style, bilingual Arabic-first + English, gamified (XP/streaks), ~10 min/course, 5-7 short lessons each ending in a 1-question quiz.

## Hard constraints for ANY new course
- Intuition-first: real-life analogies, basically no math notation, no code shown.
- Every concept is a PLAYABLE in-browser widget (drag/draw/toggle/watch-it-react).
- Short ADHD-friendly copy, both EN + AR for every string.
- Vanilla JS, NO build step, NO frameworks. The interactive demo must run in-browser with tiny/no deps: a small precomputed model, an n-gram/lookup table, precomputed embeddings, or a hand-rolled toy net. NOT a real large model.
- Best courses transfer prior mental models (turn-it-into-numbers, predict, softmax/confidence, guess→measure→nudge training loop) to a new exciting domain.

## Already built
- Course 1 "Teach a machine to see": pixels→neuron→network→training→draw a digit; a real 98% MNIST classifier runs live in-browser. Mental models: numbers, neuron/weights/bias/ReLU, layers/forward pass, gradient descent + learning rate, softmax confidence.
- Course 2 "How AI Writes": next-token prediction with a tiny in-browser n-gram model. Mental models: tokens, context, predict-the-next, temperature, reading=training, confidence≠truth (hallucination).

# The question
What should COURSE 3 be? Give me your **TOP 5 ranked candidates**.

For EACH of the 5 give:
1. Title (honest, learner-facing) + the ONE aha idea.
2. Why it’s a strong pick: audience pull ("I’ve always wondered…") + how it transfers Course 1/2 mental models.
3. In-browser buildability: exactly what tiny model/data/hand-rolled demo makes the key interaction real (be concrete — this is the deciding constraint).
4. A 5-step lesson-arc seed (just step titles).
5. Biggest risk/failure mode.

Then end with: your **#1 pick and a one-paragraph defense**, and note which candidate has the best pull-to-buildability ratio.
Be concrete and concise. Assume a strong implementer. Rank by (pull × transfer × buildability).
