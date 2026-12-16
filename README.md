# Math-Sound-Graph

Math-Sound-Graph is a browser-based tool that turns mathematical functions into both visual graphs and sound. Enter an expression, adjust the graph and audio settings, then play it or export the result. It also repairs several common formatting mistakes in pasted formulas.

# Features

- Plot mathematical functions on an interactive canvas.
- Turn graph values into changing audio frequencies.
- Use common functions such as `sin`, `cos`, `floor`, `abs`, and `exp`.
- Use constants including `pi`, `π`, and `e`.
- Write piecewise functions and comparisons.
- Define helper functions and variables alongside the main `y =` expression.
- Automatically repair common formula formatting issues, including omitted `piecewise(`, missing piecewise commas, and joined variable definitions.
- Recognize implicit multiplication such as `2x` and `4 x`.
- Choose sine, triangle, square, or sawtooth sound.
- Set graph bounds, duration, and low and high playback frequencies.
- Save generated audio as a WAV file.
- Record the graph and sound as a video where browser support allows.
- Switch between light and dark themes.

# Setup

**Download:** Clone the repository or download its ZIP from [GitHub](https://github.com/Tanzil-Alam/Math-Sound-Graph).

```powershell
git clone https://github.com/Tanzil-Alam/Math-Sound-Graph.git
cd Math-Sound-Graph
```

Run a local web server from the project folder:

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000` in a modern browser. No package installation is required.

**Update:** Open a terminal in the project folder and run:

```powershell
git pull --ff-only
```

If you downloaded a ZIP instead, download the latest ZIP from GitHub and replace the old project files.

# My Idea

The idea behind the project is to make mathematical functions easier to explore by letting people see their shapes and hear how their values change. It combines graphing and sound in one simple browser experience.

# AI Usage

AI assisted with improving the formula parser to handle common pasted syntax mistakes. it is under 5%
# Struggles

The hardest part is parsing formulas that may contain inconsistent spacing, implicit multiplication, piecewise conditions, and multiple helper definitions. Automatic repairs must handle common mistakes without silently guessing values for variables that are genuinely undefined.

# Demo

for watching the demo, go to - https://tanzil-alam.github.io/Math-Sound-Graph/ 


Repository: [Tanzil-Alam/Math-Sound-Graph](https://github.com/Tanzil-Alam/Math-Sound-Graph)

# Image

<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/40aad0c7-1f21-4404-bf09-32f54b7593b2" />


# Thank you

Thank you for reviewing Math-Sound-Graph. Bye, and enjoy exploring math through sound!
