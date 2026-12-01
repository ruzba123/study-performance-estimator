# Study Performance Estimator

## Project Overview
Study Performance Estimator is a responsive website designed to help high school students estimate their potential exam performance based on their academic results, study habits and exam preparation.

The website uses HTML5, CSS3 and vanilla JavaScript. It does not use AI, machine learning, external APIs or backend services.

## Features

- **Performance Estimation:** Estimates potential exam results using previous and practice test scores.
- **Student Data Collection:** Collects subject details, target grades and study habits.
- **Results Dashboard:** Displays estimated percentages, grades and performance status.
- **Progress Tracking:** Saves and compares previous estimates.
- **Recommendations:** Provides suggestions based on students' actual submitted information.
- **Multiple Test Entries:** Allows students to record multiple previous and practice test results.
- **Data Storage:** Uses browser localStorage to save records.
- **Data Management:** Allows students to edit, delete and export saved records.
- **Responsive Design:** Supports desktop, tablet and mobile devices.

## Technologies Used

- HTML5 – Website structure.
- CSS3 – Styling and responsive layout.
- JavaScript – Calculations, validation and interactive features.
- localStorage – Saving student records locally.

## Project Structure

```text
study-performance-estimator/
│
├── index.html
├── style.css
├── script.js
└── README.md
```

## How to Run

1. Download or extract the project folder.
2. Open the folder in Visual Studio Code or another code editor.
3. Make sure all three files are in the same directory.
4. Open `index.html` in a web browser.
5. Enter your academic information and calculate your estimated performance.

No additional installations or dependencies are required.

## Performance Estimation Formula

The estimator calculates a result using four main components:

1. **Test Performance:** Previous test average (40%) and practice test average (60%) when both are available.
2. **Study Habits:** Weekly study hours, study days and homework completion.
3. **Preparation Progress:** Current revision progress and days remaining until the exam.
4. **Performance Trend:** Changes between earlier and more recent test results.

The final estimate is calculated by combining the test average with the study, preparation and trend adjustments.

The result is restricted to a range of 0–100%.

## Data Storage

Student records are saved using browser localStorage.

This means:
- Information remains available when the browser is reopened.
- Records can be edited or deleted.
- Students can export their saved information.
- Data is stored locally rather than sent to an external server.

Clearing browser data may permanently remove saved records.

## Important Disclaimer

The estimated exam result is an approximate calculation based on the information provided by the student.

It is not a guaranteed exam result or a scientifically validated prediction. Actual academic performance may differ.

## Customisation

Developers can customise the project by:

- Changing colours and fonts in `style.css`.
- Modifying the estimation weights and calculations in `script.js`.
- Adding new form fields in `index.html`.
- Adjusting recommendation rules in `script.js`.
- Changing dashboard layouts and components.

## Project Objective

The objective of Study Performance Estimator is to help high school students understand their current academic performance, monitor their preparation and identify areas where they can improve.
