# Network Router QoS Simulation using Binary Heap data structure

**Student Name:** Shani Kalimi

## Overview
This project features an interactive, visual simulation demonstrating a **Quality of Service (QoS)** scheduling mechanism within a Software Router. The simulation illustrates in real-time how a router receives, prioritizes, and processes data packets originating from various applications (e.g., Emergency services, Zoom meetings, Streaming, and Email).

The core of the prioritization engine is built upon a **Binary Min-Heap** data structure, enabling smart and efficient load management, especially during extreme conditions like Buffer Overflow.

## Key Features
* **Real-Time Visualization:** 60 FPS Canvas rendering of moving packets and dynamic tree updates.
* **Custom Min-Heap Implementation:** Efficient O(log n) packet prioritization.
* **Smart Admission Control:** Simulates buffer overflow and preemption (packet dropping based on priority).
* **Interactive UI:** Inject specific packets or run automated traffic testing.

## Tech Stack
* **Frontend:** HTML5, CSS3
* **Logic & Rendering:** Vanilla JavaScript (ES6+), HTML5 Canvas API
* **Deployment:** Netlify

## The Algorithm: Binary Min-Heap
Instead of a standard FIFO (First-In-First-Out) queue, the router utilizes a Min-Heap to manage the waiting line.
* **Prioritization Strategy:** Each packet is assigned a numerical priority ranging from 0 (Highest priority - Emergency) to 5 (Lowest priority - Background Email traffic).
* **Time Complexity:** Inserting a new packet (`push`) and extracting the most urgent packet (`pop`) are performed with a time complexity of O(log n).
* **Engineering Advantage:** Unlike arrays or linked lists that require an O(n) linear scan to find the highest priority element, the Heap guarantees that the most critical packet is always available at the root in O(1) time, while keeping update times extremely fast at O(log n). This is crucial for software routing systems that must handle millions of packets per second.

## How to Use the Simulation

You can play around with the live simulation right here in your browser: 
**[Live Demo](https://prismatic-vacherin-8eef47.netlify.app/)**

Packets arrive from the left side, enter the router's queue (which I visualized as a Binary Tree), and then exit to the right when they get processed. To show what happens under heavy load, I set the router's memory limit to 40 packets. When the router is completely full and a new, highly urgent packet arrives, it triggers a "Preemption" mechanism. Basically, the urgent packet will literally kick out a lower-priority packet from the tree to take its place. This is a really cool way to actually *see* the concept of "Starvation" happening in real-time, where low-priority background traffic gets dropped to make room for critical data!

### System Controls:
* **Reset Simulation:** Clears all data, empties the tree, and resets the dropped packet statistics.
* **Inject Zoom/Net/Email:** Injects a single background traffic packet. The packet type (Priority 1, 3, or 5) is chosen randomly using a uniform distribution.
* **Inject Critical (P:0):** Injects a critical emergency packet (Top Priority). This button is designed to demonstrate a system interrupt and the immediate preemption of other packets when the queue is full.
* **Toggle Auto Traffic:** Turns on/off the automatic injection of background traffic (at a steady rate of 1 packet every 30 frames).
* **Process Next Packet:** Simulates the router's processing cycle by popping the most urgent packet from the top of the tree (the root) and dispatching it to its destination.

---

## Code Architecture & Implementation
This project was developed in **Vanilla JavaScript** (no external frameworks), utilizing the **HTML5 Canvas** API for real-time 60 FPS graphical rendering.

The code follows an Object-Oriented Programming (OOP) structure and is divided into several core components:

### 1. `MinHeap` Class (Data Structure)
Since JavaScript does not have a built-in Heap, a custom array-based implementation was created.
* **`bubbleUp` / `bubbleDown`:** Helper methods that maintain the heap property after every insertion or deletion.
* **`compare(a, b)`:** The comparator function first evaluates the priority level. In the event of a tie, it compares the Timestamp (arrival time/ID) to ensure fairness, preventing packet starvation.
* **`removeAt(idx)`:** A critical method that allows the deletion of a specific node from the tree during a memory overflow, making room for a higher-priority packet to take its place.

### 2. `Packet` Class (Data Payload)
Represents a data packet object. Each packet stores its application type, priority level, arrival Timestamp (ID), physical (X, Y) coordinates on the canvas, and its current state (`STATE_APPROACHING`, `STATE_QUEUED`, `STATE_DEPARTING`). The class includes a `draw` method responsible for rendering the packet (either as a moving square or as a circular node within the tree).

### 3. QoS Logic & Network Simulation
The core networking logic resides in the main animation loop, pushing the data structure beyond a simple queue to a realistic Quality of Service (QoS) router. The system simulates real-world network congestion handling:

* **Admission Control:** When a packet arrives, the router checks if there is available space (`heap.size < BUFFER_MAX_SIZE`). If so, it is safely queued.
* **Preemption (Tail Drop Avoidance):** Standard FIFO routers drop newly arriving packets when the buffer is full (Tail Drop). To implement true QoS, mirroring the architecture of modern Software Routers, this simulation uses a Preemption algorithm. It scans the heap, identifies the lowest-priority packet (and the newest among them to protect older packets), evicts it (`removeAt`), and injects the critical packet. This dynamically enforces priority even at 100% capacity, accurately reflecting real-world network congestion management.
* **Starvation Prevention (Tie-Breaker):** A standard Heap is unstable and can trap packets of the same priority indefinitely. By integrating the `Timestamp/ID` into the heap's comparator, the router ensures strict FIFO behavior within the same priority class, preventing packet Starvation.
* **Jitter & Packet Loss Mitigation:** The visualizer dynamically demonstrates how the Priority Queue guarantees constant low latency for critical traffic (mitigating Jitter for Zoom/Voice) while intelligently managing Packet Loss by dropping only non-essential traffic (like Emails) during severe network spikes.

### 4. Render Loop (`requestAnimationFrame`)
The graphics engine clears the Canvas every frame, recalculates the node positions for the tree (using a geometric calculation in `calcTreePositions`), updates the coordinates of moving packets, and renders all hardware visuals and UI statistics on the screen.
