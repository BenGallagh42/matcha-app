# Matcha Matching Algorithm

How does Matcha decide which profiles to show you first?

Instead of relying on a single sorting factor like distance alone, Matcha evaluates multiple criteria at the same time to compute a composite **Match Score** for every candidate profile.

* **Multi-Criteria Evaluation**: Combines geographical location, shared interest tags, and account fame rating into one unified score.
* **Balanced Weights**:
  * **45% Distance**: Prioritizes nearby users using an exponential decay formula.
  * **35% Shared Tags**: Rewards common hobbies and mutual interests.
  * **20% Fame Rating**: Gives a small boost to active accounts.
* **Default Sorting**: When browsing without manual filters, profiles automatically rank by **Match Score descending**.
* **User Overrides**: Manual UI sort selections (Age, Distance, Fame, or Tags) instantly override the default composite score ranking when applied.

---

## Flow

```mermaid
graph TD
    A[Fetch Discovery Candidates] --> B[Calculate Metrics for Each Candidate]

    subgraph Evaluation Flow ["Multi-Criteria Pipeline"]
        B --> C1[Distance Score Component]
        B --> C2[Shared Tags Score Component]
        B --> C3[Fame Rating Score Component]
    end

    C1 --> D[Compute Weighted Match Score]
    C2 --> D
    C3 --> D

    D --> E{User Sort Selection?}

    E -- No explicit sort --> F[Sort by Match Score Descending]
    E -- Manual override chosen --> G[Sort by Selected Field: Age, Distance, Fame, or Tags]

    F --> H[Return Sorted Discovery Feed]
    G --> H
```


## Math

```mermaid
graph LR
    subgraph Raw Inputs
        D_in[Distance in km]
        T_in[Shared Tags Count]
        F_in[Fame Rating 0-100]
    end

    subgraph Sub-Scoring Functions
        D_in -->|"Exponential Decay<br/>100 * e^(-dist / 25)"| SD[Distance Score: 0 - 100]
        T_in -->|"Linear Capped Multiplier<br/>min(100, count * 25)"| ST[Tags Score: 0 - 100]
        F_in -->|"Normalized Scale<br/>fame_rating"| SF[Fame Score: 0 - 100]
    end

    subgraph Weights & Summation
        SD --> W1["× 0.45 (45%)"]
        ST --> W2["× 0.35 (35%)"]
        SF --> W3["× 0.20 (20%)"]
    end

    W1 --> SUM((+))
    W2 --> SUM
    W3 --> SUM

    SUM --> Final[Final Composite Match Score: 0 - 100]
```

---

## The Scoring Formula

Every candidate profile receives a score between **0 and 100 points**:

$$\text{Match Score} = (0.45 \times S_{\text{distance}}) + (0.35 \times S_{\text{tags}}) + (0.20 \times S_{\text{fame}})$$

### Breakdown of the 3 Metrics

#### 1. Distance Score ($S_{\text{distance}}$) — Weight: 45%
* **Goal**: Prioritize local profiles close to you without setting a harsh cutoff boundary.
* **Calculation**: Uses an **exponential decay** formula powered by **Euler's number ($e \approx 2.71828$)**:

$$S_{\text{distance}} = 100 \times e^{\left(-\frac{\text{distance}}{25}\right)}$$

* **Why Euler's Number ($e$) and Decay?**:
  * $e$ is the mathematical constant used to model natural growth and decay smoothly.
  * The negative sign ($\mathbf{-}$) turns standard exponential growth into smooth **exponential decay**.
  * Dividing distance by $25$ acts as our scaling radius factor. At 25 km away, a profile keeps roughly $36.8\%$ ($\frac{1}{e}$) of its max distance score.
* **What it means in practice**:
  * **0 km away**: ~100 points ($e^0 = 1$)
  * **10 km away**: ~67 points
  * **25 km away**: ~36 points
  * **50 km away**: ~13 points

#### 2. Shared Tags Score ($S_{\text{tags}}$) — Weight: 35%
* **Goal**: Reward shared interests and common hobbies to find good matches.
* **Calculation**: Adds **25 points** per matching tag, capped at a maximum of 100 points:

$$S_{\text{tags}} = \min(100, \text{shared\_tags\_count} \times 25)$$

* **What it means in practice**:
  * **0 shared tags**: 0 points
  * **2 shared tags**: 50 points
  * **4+ shared tags**: 100 points (Max score)

#### 3. Fame Rating Score ($S_{\text{fame}}$) — Weight: 20%
* **Goal**: Give a small visibility boost to active accounts with good engagement.
* **Calculation**: Takes the candidate's normalized Fame Rating (scaled between 0 and 100):

$$S_{\text{fame}} = \text{fame\_rating}$$

---

## Example Scenario

Imagine you are browsing in Bangkok, and two potential matches exist:

| Candidate | Distance | Shared Tags | Fame Rating |
| :--- | :--- | :--- | :--- |
| **Candidate A (Near, No Tags)** | 0.2 km away | 0 common tags | 10.0 |
| **Candidate B (Farther, High Match)** | 2.0 km away | 4 common tags | 80.0 |

### Calculations

1. **Candidate A**:
   * $S_{\text{distance}} = 100 \times e^{-0.2/25} = 99.2$
   * $S_{\text{tags}} = 0 \times 25 = 0$
   * $S_{\text{fame}} = 10.0$
   * **Final Match Score**: $(99.2 \times 0.45) + (0 \times 0.35) + (10.0 \times 0.20) = \mathbf{46.64}$

2. **Candidate B**:
   * $S_{\text{distance}} = 100 \times e^{-2.0/25} = 92.3$
   * $S_{\text{tags}} = 4 \times 25 = 100$
   * $S_{\text{fame}} = 80.0$
   * **Final Match Score**: $(92.3 \times 0.45) + (100 \times 0.35) + (80.0 \times 0.20) = \mathbf{92.53}$

**Result**: Candidate B ranks #1 on your suggestion list. Even though Candidate A is slightly closer, Candidate B shares way more interests and has a better reputation score, making them a much better match.

---

## User Sort Overrides

When you view your suggestions without applying manual sorts, profiles order by **Match Score descending**.

If you explicitly pick a single sort filter in the UI (e.g., *Sort by Age*, *Sort by Fame*, *Sort by Distance*, or *Sort by Common Tags*), your manual selection overrides the default composite score ranking.
