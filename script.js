const canvas = document.getElementById('simCanvas');
const ctx = canvas.getContext('2d');

// --- Configuration & Styling ---
const WIDTH = 1100, HEIGHT = 750;
const UI_WIDTH = 250;
const SIM_AREA_WIDTH = WIDTH - UI_WIDTH;
const INPUT_PORT_X = UI_WIDTH;
const OUTPUT_PORT_X = WIDTH - 50;
const PACKET_SIZE = 35, PACKET_SPEED = 5;
const QUEUE_Y = 650;

const NODE_RADIUS = 28, TREE_TOP_Y = 100, V_GAP = 120;
const MAX_TREE_NODES = 15;
const BUFFER_MAX_SIZE = 40;

const STATE_APPROACHING = 0, STATE_QUEUED = 1, STATE_DEPARTING = 2;

const PACKET_TYPES = {0: "Emergency", 1: "Zoom", 3: "Streaming", 5: "Mail"};
const PACKET_COLORS = {
    0: "rgb(231, 76, 60)", 
    1: "rgb(46, 204, 113)", 
    3: "rgb(241, 196, 15)", 
    5: "rgb(189, 195, 199)"
};

// הגדרת המונה הגלובלי
let packetCounter = 1; 

// --- Min-Heap Implementation ---
class MinHeap {
    constructor() { this.data = []; }
    get size() { return this.data.length; }
    
    compare(a, b) {
        // שימוש ב-ID כשובר שוויון (במקום timestamp) להמחשה ויזואלית
        if (a.priority === b.priority) return a.id - b.id;
        return a.priority - b.priority;
    }
    
    push(val) {
        this.data.push(val);
        this.bubbleUp(this.data.length - 1);
    }
    
    pop() {
        if (this.data.length === 0) return null;
        if (this.data.length === 1) return this.data.pop();
        const min = this.data[0];
        this.data[0] = this.data.pop();
        this.bubbleDown(0);
        return min;
    }

    removeAt(idx) {
        if (idx === this.data.length - 1) return this.data.pop();
        const removed = this.data[idx];
        this.data[idx] = this.data.pop();
        this.bubbleUp(idx);
        this.bubbleDown(idx);
        return removed;
    }
    
    bubbleUp(idx) {
        while (idx > 0) {
            let parent = Math.floor((idx - 1) / 2);
            if (this.compare(this.data[idx], this.data[parent]) < 0) {
                [this.data[idx], this.data[parent]] = [this.data[parent], this.data[idx]];
                idx = parent;
            } else break;
        }
    }
    
    bubbleDown(idx) {
        let last = this.data.length - 1;
        while (true) {
            let left = 2 * idx + 1, right = 2 * idx + 2, minIdx = idx;
            if (left <= last && this.compare(this.data[left], this.data[minIdx]) < 0) minIdx = left;
            if (right <= last && this.compare(this.data[right], this.data[minIdx]) < 0) minIdx = right;
            if (minIdx !== idx) {
                [this.data[idx], this.data[minIdx]] = [this.data[minIdx], this.data[idx]];
                idx = minIdx;
            } else break;
        }
    }
}

// --- Classes ---
class Packet {
    constructor(priority, app_name) {
        this.priority = priority;
        this.app_name = app_name;
        this.id = packetCounter++; // הקצאת מספר סידורי וקידום המונה
        this.color = PACKET_COLORS[priority];
        this.state = STATE_APPROACHING;
        this.x = INPUT_PORT_X - (PACKET_SIZE * 2);
        this.y = QUEUE_Y;
    }

    draw(ctx, x, y, draw_as_node = false, alpha = 1.0) {
        ctx.globalAlpha = alpha;
        if (draw_as_node) {
            ctx.beginPath();
            ctx.arc(x, y, NODE_RADIUS + 2, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(0,0,0,1)";
            ctx.fill();

            ctx.beginPath();
            ctx.arc(x, y, NODE_RADIUS, 0, Math.PI * 2);
            ctx.fillStyle = this.color;
            ctx.fill();

            ctx.fillStyle = this.priority === 3 ? "black" : "white";
            ctx.font = "bold 16px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(this.priority, x, y - 4); // הזזנו טיפה למעלה

            // התוספת החדשה: ציור ה-ID מתחת לעדיפות
            ctx.font = "normal 11px Arial";
            ctx.fillText("id:" + this.id, x, y + 10);

            ctx.fillStyle = "black";
            ctx.font = "bold 14px Arial";
            ctx.fillText(this.app_name, x, y + NODE_RADIUS + 15);
        } else {
            ctx.fillStyle = this.color;
            ctx.fillRect(x - PACKET_SIZE/2, y - PACKET_SIZE/2, PACKET_SIZE, PACKET_SIZE);
            ctx.strokeStyle = "black";
            ctx.lineWidth = 2;
            ctx.strokeRect(x - PACKET_SIZE/2, y - PACKET_SIZE/2, PACKET_SIZE, PACKET_SIZE);

            ctx.fillStyle = this.priority === 3 ? "black" : "white";
            ctx.font = "bold 16px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(this.priority, x, y - 4); // הזזנו טיפה למעלה

            // התוספת החדשה: ציור ה-ID בחבילה מרובעת
            ctx.font = "normal 10px Arial";
            ctx.fillText("id:" + this.id, x, y + 10);

            ctx.fillStyle = "black";
            ctx.font = "bold 12px Arial";
            ctx.fillText(this.app_name, x, y + PACKET_SIZE/2 + 10);
        }
        ctx.globalAlpha = 1.0;
    }
}

class FadingPacket {
    constructor(x, y, packet) {
        this.x = x; this.y = y; this.packet = packet;
        this.alpha = 1.0;
        this.vy = -10;
        this.vx = (Math.random() - 0.5) * 8;
    }
    update() {
        this.x += this.vx; this.y += this.vy;
        this.vy += 0.6; this.alpha -= 0.02;
        return this.alpha > 0;
    }
    draw(ctx) {
        this.packet.draw(ctx, this.x, this.y, true, Math.max(0, this.alpha));
    }
}

// --- State ---
let heap = new MinHeap();
let active_packets = [];
let fading_packets = [];
let auto_traffic = false;
let dropped_stats = {0: 0, 1: 0, 3: 0, 5: 0};
let frame_count = 0;

// --- Actions ---
function injectPacket() {
    const choices = [{p: 1, n: "Zoom"}, {p: 3, n: "Net"}, {p: 5, n: "Mail"}];
    const choice = choices[Math.floor(Math.random() * choices.length)];
    active_packets.push(new Packet(choice.p, choice.n));
}
function injectEmergency() { active_packets.push(new Packet(0, "EMG")); }
function processNext() {
    if (heap.size > 0) {
        let p = heap.pop();
        p.state = STATE_DEPARTING;
        p.x = OUTPUT_PORT_X - (PACKET_SIZE * 2);
        p.y = QUEUE_Y + 20;
        active_packets.push(p);
    }
}
function toggleAuto() { auto_traffic = !auto_traffic; }
function resetAll() {
    heap = new MinHeap();
    active_packets = [];
    fading_packets = [];
    auto_traffic = false;
    dropped_stats = {0: 0, 1: 0, 3: 0, 5: 0};
    packetCounter = 1; // איפוס המונה!
}

// --- UI Buttons ---
const buttons = [
    {x: 25, y: 100, w: 200, h: 30, text: "Reset Simulation", col: "#7f8c8d", action: resetAll},
    {x: 25, y: 200, w: 200, h: 40, text: "Inject Zoom/Net/Email", col: "#2e86c1", action: injectPacket},
    {x: 25, y: 260, w: 200, h: 40, text: "Inject Critical (P:0)", col: "#c0392b", action: injectEmergency},
    {x: 25, y: 340, w: 200, h: 40, text: "Toggle Auto Traffic", col: "#2ecc71", action: toggleAuto, isAutoToggle: true},
    {x: 25, y: 420, w: 200, h: 60, text: "Process Next Packet", col: "#8e44ad", action: processNext}
];

canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    buttons.forEach(b => {
        if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) b.action();
    });
});

// --- Tree Layout ---
function calcTreePositions() {
    let pos = {};
    const cx = INPUT_PORT_X + SIM_AREA_WIDTH / 2;
    pos[0] = {x: cx, y: TREE_TOP_Y + NODE_RADIUS};
    const sw = (SIM_AREA_WIDTH - 100) / 8;
    const startX = INPUT_PORT_X + 50;
    
    for (let i = 7; i < 15; i++) pos[i] = {x: startX + (i-7)*sw + sw/2, y: TREE_TOP_Y + 3*V_GAP};
    for (let i = 3; i < 7; i++) pos[i] = {x: (pos[2*i+1].x + pos[2*i+2].x)/2, y: TREE_TOP_Y + 2*V_GAP};
    for (let i = 1; i < 3; i++) pos[i] = {x: (pos[2*i+1].x + pos[2*i+2].x)/2, y: TREE_TOP_Y + V_GAP};
    return pos;
}
const tree_pos = calcTreePositions();

// --- Main Loop ---
function animate() {
    frame_count++;
    if (auto_traffic && frame_count % 30 === 0) injectPacket();

    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    
    // Backgrounds
    ctx.fillStyle = "rgb(255, 255, 255)";
    ctx.fillRect(INPUT_PORT_X, 0, SIM_AREA_WIDTH, HEIGHT);
    ctx.strokeStyle = "black"; ctx.lineWidth = 3;
    ctx.strokeRect(INPUT_PORT_X, 0, SIM_AREA_WIDTH, HEIGHT);

    // Update & Draw Packets
    for (let i = active_packets.length - 1; i >= 0; i--) {
        let p = active_packets[i];
        if (p.state === STATE_APPROACHING) {
            if (p.x < INPUT_PORT_X) {
                p.x += PACKET_SPEED;
                p.draw(ctx, p.x, p.y);
            } else {
                if (heap.size < BUFFER_MAX_SIZE) {
                    p.state = STATE_QUEUED;
                    heap.push(p);
                } else {
                    let worstIdx = 0;
                    for(let j=1; j<heap.size; j++) {
                        if(heap.data[j].priority > heap.data[worstIdx].priority) worstIdx = j;
                    }
                    if (p.priority < heap.data[worstIdx].priority) {
                        let victim = heap.removeAt(worstIdx);
                        let v_pos = worstIdx < MAX_TREE_NODES ? tree_pos[worstIdx] : {x: INPUT_PORT_X+150, y: QUEUE_Y-100};
                        fading_packets.push(new FadingPacket(v_pos.x, v_pos.y, victim));
                        dropped_stats[victim.priority]++;
                        p.state = STATE_QUEUED;
                        heap.push(p);
                    } else {
                        fading_packets.push(new FadingPacket(p.x + 20, p.y, p));
                        dropped_stats[p.priority]++;
                    }
                }
                active_packets.splice(i, 1);
            }
        } else if (p.state === STATE_DEPARTING) {
            p.x += (OUTPUT_PORT_X - p.x) * 0.1 > PACKET_SPEED ? (OUTPUT_PORT_X - p.x) * 0.1 : PACKET_SPEED;
            p.draw(ctx, p.x, p.y);
            if (p.x > WIDTH) active_packets.splice(i, 1);
        }
    }

    // Draw Tree Edges
    ctx.strokeStyle = "black"; ctx.lineWidth = 3;
    for (let i = 0; i < Math.min(heap.size, MAX_TREE_NODES); i++) {
        let px = tree_pos[i].x, py = tree_pos[i].y;
        [2*i+1, 2*i+2].forEach(c => {
            if (c < Math.min(heap.size, MAX_TREE_NODES)) {
                ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(tree_pos[c].x, tree_pos[c].y); ctx.stroke();
            }
        });
    }
    
    // Draw Tree Nodes
    for (let i = 0; i < Math.min(heap.size, MAX_TREE_NODES); i++) {
        heap.data[i].draw(ctx, tree_pos[i].x, tree_pos[i].y, true);
    }

    // Draw Fading
    for (let i = fading_packets.length - 1; i >= 0; i--) {
        if (!fading_packets[i].update()) fading_packets.splice(i, 1);
        else fading_packets[i].draw(ctx);
    }

    // Draw Hardware Router
    const hw_w = 250, hw_h = 60;
    const hw_x = INPUT_PORT_X + SIM_AREA_WIDTH/2 - hw_w/2;
    const hw_y = TREE_TOP_Y + 3*V_GAP + NODE_RADIUS + 40;
    
    ctx.fillStyle = "rgb(52, 73, 94)";
    ctx.beginPath(); ctx.roundRect(hw_x, hw_y, hw_w, hw_h, 15); ctx.fill(); ctx.stroke();
    
    ctx.fillStyle = "white"; ctx.font = "bold 16px Arial"; ctx.textAlign = "center";
    ctx.fillText("NETWORK ROUTER", hw_x + hw_w/2, hw_y + hw_h/2);

    ctx.beginPath(); ctx.moveTo(0, QUEUE_Y); ctx.lineTo(WIDTH, QUEUE_Y); ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hw_x + hw_w/4, hw_y + hw_h); ctx.lineTo(hw_x + hw_w/4, QUEUE_Y); ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hw_x + 3*hw_w/4, hw_y + hw_h); ctx.lineTo(hw_x + 3*hw_w/4, QUEUE_Y); ctx.stroke();

    ctx.fillStyle = "black"; ctx.font = "bold 14px Arial";
    ctx.textAlign = "right"; ctx.fillText("ROUTER IN", hw_x + hw_w/4 - 10, hw_y + hw_h + 15);
    ctx.textAlign = "left"; ctx.fillText("ROUTER OUT", hw_x + 3*hw_w/4 + 10, hw_y + hw_h + 15);

    // Sidebar UI
    ctx.fillStyle = "rgb(44, 62, 80)";
    ctx.fillRect(0, 0, UI_WIDTH, HEIGHT);
    
    ctx.fillStyle = "white"; ctx.font = "bold 22px Arial"; ctx.textAlign = "left";
    ctx.fillText("Router QoS Sim", 20, 30);

    buttons.forEach(b => {
        ctx.fillStyle = (b.isAutoToggle && auto_traffic) ? "#e74c3c" : b.col;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = "black"; ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = "white"; ctx.font = "bold 16px Arial"; ctx.textAlign = "center";
        let txt = b.text;
        if (b.isAutoToggle) txt = auto_traffic ? "Auto Traffic: ON" : "Auto Traffic: OFF";
        ctx.fillText(txt, b.x + b.w/2, b.y + b.h/2);
    });

    ctx.textAlign = "left"; ctx.fillStyle = "white";
    ctx.fillText(`Memory: ${heap.size}/${BUFFER_MAX_SIZE}`, 20, 520);
    ctx.fillStyle = "#e74c3c"; ctx.fillText("DROPPED (STARVATION):", 20, 550);
    
    let statsY = 580;
    Object.keys(dropped_stats).forEach(prio => {
        ctx.fillStyle = PACKET_COLORS[prio];
        ctx.fillText(`${PACKET_TYPES[prio]}: ${dropped_stats[prio]}`, 30, statsY);
        statsY += 22;
    });

    requestAnimationFrame(animate);
}

// Start
animate();