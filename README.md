# Interactive Chemistry Syllabus

A self-contained chemistry revision app organised into 26 lecture topics, with learning outcomes and matched question-and-answer flipcards.

## Open the app

Download or clone this repository and open `index.html` in a browser. No installation, build step or account is required. The same files can be served by a static web host.

## Features

- Opening welcome message with OK and Escape dismissal.
- H2 Chemistry (9476) beside Select topic.
- Topic drawer with individual topic mastery and overall progress.
- Independent checkboxes for learning-outcome subparts.
- Click an outcome number or its text to cycle its highlight from no colour to yellow to green.
- Red triangles open available worked examples; click a card to flip between its question and answer.
- Inline image enlargement and keyboard support for flipcards.
- Mastery bars change from orange to yellow at 50%, then green at 100%.
- Progress and highlights are saved in the current browser.

Saved progress belongs to the browser and site address being used. Opening this app at a new address starts a separate set of saved progress.

## Repository contents

`index.html`, `styles.css` and `app.js` provide the interface. `data/syllabus.js` contains the topic, outcome and flipcard mappings. `assets/` contains the app images.

This repository contains the current runnable app. The original lecture documents, summary PowerPoint files and syllabus PDF are maintained separately.
