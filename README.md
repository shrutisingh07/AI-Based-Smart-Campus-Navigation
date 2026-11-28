# 🧭 AI-Based Smart Campus Navigation System

An intelligent and interactive campus navigation platform designed to help students, faculty members, staff, and visitors easily navigate a university campus. The system provides location search, optimized route guidance, outdoor and indoor navigation, and a foundation for AI-powered congestion prediction.

## 📌 Project Overview

Navigating a large university campus can be challenging, especially for new students and visitors who are unfamiliar with building locations, departments, classrooms, and internal pathways.

The **AI-Based Smart Campus Navigation System** aims to solve this problem by providing a digital representation of the campus with interactive maps and route guidance.

The system allows users to select their starting point and destination, view calculated routes, and follow step-by-step walking instructions. It also includes indoor navigation to help users locate rooms within campus buildings.

The project is designed to evolve into an intelligent navigation solution by integrating graph-based pathfinding algorithms and Machine Learning-based crowd prediction.

## ✨ Key Features

- **Interactive Campus Map:** Explore campus locations through an interactive outdoor map.
- **Location Search:** Search and navigate between different campus destinations.
- **Route Calculation:** Generate routes between selected source and destination locations.
- **Indoor Navigation:** Navigate between rooms within buildings by selecting the building, floor, starting room, and destination room.
- **Step-by-Step Directions:** Receive walking instructions to reach the selected destination.
- **Voice Guidance:** Optional voice assistance for a more convenient navigation experience.
- **47 Campus Destinations:** Includes a listing of 47 campus destinations.
- **AI/ML-Based Future Enhancement:** Designed to support congestion prediction and intelligent route optimization.

## 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Structure of the web application |
| CSS3 | Styling and user interface |
| JavaScript | Navigation logic, route calculation, and interactivity |
| Graph Data Structures | Representing campus locations and pathways |
| A* Algorithm | Planned advanced pathfinding integration |
| SPFA Algorithm | Planned shortest-path comparison and validation |
| Machine Learning | Planned congestion prediction |

## 🧠 System Architecture

The proposed system consists of the following major components:

1. **User Interface:** Allows users to interact with the campus map and select destinations.
2. **Input Processing:** Processes the selected source and destination.
3. **Campus Data Management:** Maintains campus locations, pathways, and coordinates.
4. **Campus Graph Construction:** Represents campus locations as nodes and connecting pathways as weighted edges.
5. **Route Calculation:** Calculates suitable routes between selected locations.
6. **Indoor Navigation:** Supports navigation between rooms and floors.
7. **AI/ML Enhancement:** Planned component for predicting campus congestion and improving route selection.

## ⚙️ Algorithms

### A* (A-Star) Algorithm
A heuristic-based pathfinding algorithm intended to identify efficient routes between campus locations using the actual path cost and estimated remaining distance.

### SPFA (Shortest Path Faster Algorithm)
A shortest-path algorithm planned for route-cost comparison and validation against the A* algorithm.

### Machine Learning-Based Congestion Prediction
A planned enhancement that will analyze factors such as:
- Time of day
- Day of the week
- Campus schedules
- Crowd levels
- Historical campus movement patterns

The predicted congestion values can be used to adjust pathway weights and recommend alternative routes.

## 📍 Current Implementation

The current prototype includes:

- Interactive campus navigation web application.
- 47 campus destinations.
- Outdoor campus map and route visualization.
- Indoor room-to-room navigation.
- Route calculation using JavaScript.
- Step-by-step walking instructions.
- Optional voice guidance.

**Note:** Advanced A* and SPFA integration and Machine Learning-based congestion prediction are planned enhancements. Real campus coordinates, pathways, and indoor floor plans also require further validation.

## 🚀 Future Scope

- Integration of A* and SPFA pathfinding algorithms.
- Development of a Machine Learning model for crowd prediction.
- Dynamic route optimization based on predicted congestion.
- Integration of verified campus location and pathway data.
- GPS-based outdoor navigation.
- Improved indoor positioning and multi-floor navigation.
- Enhanced voice-based navigation.
- Accessibility-aware route recommendations.
- Performance evaluation with actual campus users.

## 🎯 Project Objectives

- Simplify navigation within large educational campuses.
- Provide interactive outdoor and indoor navigation.
- Improve route selection using graph-based algorithms.
- Develop an intelligent navigation system using AI and Machine Learning.
- Reduce the difficulties faced by new students and campus visitors.

## 👩‍💻 Project Team

**Developed as a B.Tech Computer Science and Engineering Capstone Project**

- Chennam Shetty Deekshitha Deesha
- Jayashree R
- Shruti Singh
- Sagar Khathi K

**Project Guide:** Prof. B. Kamaladharan

**Institution:** Garden City University, Bengaluru

**Academic Year:** 2026–2027

---

⭐ If you find this project interesting, feel free to explore the repository and follow its development.
