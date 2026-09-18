# MatchScore Formula

Instead of relying on a single sorting factor like distance alone, Matcha evaluates multiple criteria simultaneously to compute a composite **Match Score** for every candidate profile using a **Weighted Sum Model (WSM)**.

* **Multi-Criteria Evaluation**
    - location
    - shared interests
    - profile popularity
* **Balanced Weights**:
    - 45% distance: prioritizes nearby users with smooth exponential decay.
    - 35% shared tags: common hobbies and mutual interests.
    - 20% fame rating: boosts active accounts with high engagement.
- **Who uses it?**
    - Tinder, Bumble, Netflix, Spotify, LinkedIn...

---

## Flow Diagram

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

---

## The Weighted Sum Model (Step-by-Step)

Every candidate profile receives a final score between **0 and 100 points** by combining three weighted sub-metrics using a **Weighted Sum Model**.

- Uses **[Haversine Formula](./HaversineFormula.md)** to get the actual distance in kilometers between userA and userB.
- Uses **exponential decay** powered by Euler's number ($e \approx 2.71828$) to turn the distance into a fair score
  - It's a curve where score values drop fast at first and then flatten out gradually.
  - *No hard cutoffs*, avoiding arbitrary boundaries (userB too far or drops to 0)
  - *Prioritizes local matches* as we drop quickly over the first few kilometers
  - Because it never its absolute zero, a user further away can still rank high if both users share several interests or have a high fame rating.

### 1. Distance Score ($S_{\text{distance}}$) - 45% Weight

Takes the distance (calculated via **Haversine**) and evaluates proximity using exponential decay:

$$S_{\text{distance}} = 100 \times e^{\left(-\frac{\text{distance}}{25}\right)}$$

* **0 km away**: ~100 points
* **25 km away**: ~36 points
* **50 km away**: ~13 points

### 2. Shared Tags Score ($S_{\text{tags}}$) - 35% Weight

Rewards common hobbies, giving 25 points per matching tag up to a maximum cap of 100 points:

$$S_{\text{tags}} = \min(100, \text{shared\_tags\_count} \times 25)$$

* **0 shared tags**: 0 points
* **2 shared tags**: 50 points
* **4+ shared tags**: 100 points

### 3. Fame Rating Score ($S_{\text{fame}}$) - 20% Weight

Provides a visibility boost to active accounts based on their normalized popularity rating ($0-100$ scale):

$$S_{\text{fame}} = \text{fame\_rating}$$

### 4. Final Composite Calculation

Multiply each sub-score by its respective weight and sum them together:

$$\text{Match Score} = (0.45 \times S_{\text{distance}}) + (0.35 \times S_{\text{tags}}) + (0.20 \times S_{\text{fame}})$$

---

## Example Scenario

Imagine browsing in Bangkok with two potential candidates:

| Candidate | Distance | Shared Tags | Fame Rating |
| --- | --- | --- | --- |
| **Candidate A** | 0.2 km | 0 tags | 10.0 |
| **Candidate B** | 2.0 km | 4 tags | 80.0 |

* **Candidate A Score**: $(99.2 \times 0.45) + (0 \times 0.35) + (10.0 \times 0.20) = \mathbf{46.64}$
* **Candidate B Score**: $(92.3 \times 0.45) + (100 \times 0.35) + (80.0 \times 0.20) = \mathbf{92.53}$

**Result**: Candidate B ranks higher because shared interests and profile activity heavily outweigh a minor difference in distance.

---

## Code Implementation (`browsing.service.ts`)

```typescript
export function calculateMatchScore(candidate: {
  distance: number;
  common_tags_count: number;
  fame_rating: number;
}): number {

  const distanceScore = Math.max(0, 100 * Math.exp(-candidate.distance / 25));
  const tagScore = Math.min(100, candidate.common_tags_count * 25);
  const fameScore = Math.min(100, Math.max(0, candidate.fame_rating));

  const WEIGHT_DISTANCE = 0.45;
  const WEIGHT_TAGS = 0.35;
  const WEIGHT_FAME = 0.20;

  return (
    distanceScore * WEIGHT_DISTANCE +
    tagScore * WEIGHT_TAGS +
    fameScore * WEIGHT_FAME
  );
}

```

---

## References

1. [Weighted Sum Method (Multi-Criteria Decision Making (GeeksforGeeks)](https://www.geeksforgeeks.org/dsa/weighted-sum-method-multi-criteria-decision-making/)
2. [Weighted sum model (Wikipedia)](https://en.wikipedia.org/wiki/Weighted_sum_model)
