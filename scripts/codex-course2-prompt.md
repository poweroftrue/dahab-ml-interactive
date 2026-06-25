You are advising on the curriculum design of an interactive ML-teaching web app. Give a sharp, opinionated recommendation — not a survey.

# The product
"The Hello World of ML" — a Brilliant.org-style interactive web app that teaches machine learning to ABSOLUTE beginners (no coding, no math background). Author: Dahab.

## Pedagogy (hard constraints — any new course MUST follow these)
- Intuition-first: real-life analogies before any formula. We basically never show math notation.
- No code shown to the learner, ever. No jargon without an immediate plain-language gloss.
- Every concept is a PLAYABLE interactive widget (drag sliders, draw, toggle, watch it react live), not text.
- Short, ADHD-friendly copy: 1-2 sentence blocks, bullets, scannable.
- ~10 minutes per course, 5-7 short lessons, each lesson ends with a 1-question quiz that earns XP.
- Gamified: XP, streaks, progress bar.
- Fully BILINGUAL: Arabic-first (RTL) + English. Every string ships in both.
- Built in vanilla JS, NO build step, NO frameworks. A real model runs IN THE BROWSER (int8-quantized weights, forward pass in plain JS on a <canvas>). So whatever the new course teaches, its interactive demo must be runnable in-browser with tiny/no dependencies (a small precomputed model, an n-gram table, or a hand-rolled toy net — NOT a real GPT).

## Course 1 (already built — the learner just finished this)
A complete arc from raw pixels to a working 98%-accurate handwritten-digit classifier (MNIST), running live in the browser:
1. Intro — machine learning = learning from labeled examples, not rules (flashcards analogy).
2. Pixels — an image is just 784 brightness numbers (0-255). "Always turn the thing into numbers first."
3. Neuron — a neuron is a tiny decision-maker: weigh inputs, add a bias, pass through ReLU (the "bend"). Sliders.
4. Network — stack neurons into layers (MLP). Watch a forward pass light up: 784 -> 256 -> ReLU -> 128 -> ReLU -> 10.
5. Training — gradient descent: guess, measure error (loss), step downhill; learning rate = step size (slider, ball rolling into a bowl, overshoots if too high).
6. Draw — inference: the learner DRAWS a digit, the real trained model reads it live; softmax turns 10 scores into % confidence.
7. Recap.
Emotional state at the end: "I built a real AI that reads my handwriting."

# The question
What should COURSE 2 be — the next course that unlocks right after Course 1 finishes?

Ideal Course 2:
- Builds on Course 1 by TRANSFER: reuse the same mental models (turn-it-into-numbers, predict, softmax/confidence, the guess->measure->nudge training loop) applied to a new, exciting domain — so most steps feel like "you already know this."
- Maximizes "I've always wondered how that works" pull for a general 2026 audience.
- Is genuinely buildable in-browser in the constraints above.

## My current pick (critique it, don't just agree)
"How ChatGPT actually works" — next-token prediction. Arc idea: autocomplete-on-steroids -> words become numbers (callback to Pixels) -> predict the next word = softmax over a vocabulary (callback to Draw) -> it learned by reading, same guess/check/nudge loop (callback to Training) -> why it makes things up (confidence != truth) -> you try (type a prompt, watch it generate word by word with live probabilities). In-browser demo = a tiny n-gram / char-level model over a small text corpus (no real LLM).
Runner-up: "Teach it YOUR thing" — user draws 2 of their own categories and trains a tiny classifier live (reuses the training loop).

# Deliver
1. Your verdict: is "How ChatGPT works" the best Course 2, or is there a better one? Pick ONE and defend it in 3-5 sentences.
2. If you'd change it, name the better course and why it beats mine.
3. A concrete 5-7 step lesson arc for the course you recommend: each step = {title, the ONE aha idea, the interactive widget the learner plays with, and which Course-1 concept it calls back to}.
4. The in-browser buildability plan: exactly what tiny model/data makes the key demo real without heavy dependencies.
5. One risk or failure mode to avoid in this course, and how.
Be concrete and concise. Assume a strong implementer.
