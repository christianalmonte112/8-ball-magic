// --- Firebase Configuration ---
// These global variables are provided by the environment when running in the platform.
// For local testing, you would replace these with your actual Firebase config.
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {
    // PASTE YOUR FIREBASE CONFIG OBJECT HERE FOR LOCAL TESTING
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_AUTH_DOMAIN",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_STORAGE_BUCKET",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID"
};
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// Use the globally available Firebase functions from index.html
const {
    initializeApp, getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken,
    getFirestore, collection, addDoc, query, onSnapshot, serverTimestamp, orderBy, limit
} = window.firebase;

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- DOM Element References ---
const eightBall = document.getElementById('eightBall');
const answerDiv = document.getElementById('answer');
const questionInput = document.getElementById('questionInput');
const feedContent = document.getElementById('feedContent');
const publicFeedTab = document.getElementById('publicFeedTab');
const privateHistoryTab = document.getElementById('privateHistoryTab');
const userManagementDiv = document.getElementById('userManagement');
const welcomeMessageDiv = document.getElementById('welcomeMessage');
const currentUserDisplay = document.getElementById('currentUserDisplay');
const usernameInput = document.getElementById('usernameInput');
const setUserButton = document.getElementById('setUserButton');
const gameArea = document.getElementById('gameArea');

// --- Game Data and State ---
let currentUser = null;
let currentUsername = null;
let activeTab = 'public';
let unsubscribePublic, unsubscribePrivate;

const answers = [
    "It is certain", "Decidedly so", "Without a doubt", "Yes – definitely", "You may rely on it", "As I see it, yes",
    "Most likely", "Outlook good", "Yes", "Signs point to yes", "Reply hazy", "Ask again", "Better not tell you",
    "Cannot predict now", "Concentrate & ask", "Don't count on it", "My reply is no", "My sources say no",
    "Outlook not so good", "Very doubtful", "hell nah", "you dumb as fuck for asking that question", "ask your momma", "are you high?"
];

// --- Authentication and User Management ---
onAuthStateChanged(auth, async (user) => {
    if (user) {
        currentUser = user;
        checkLocalStorageForUsername();
        setupListeners();
    } else {
        try {
            // This part is for the platform environment; for local, it will just sign in anonymously.
            if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
                await signInWithCustomToken(auth, __initial_auth_token);
            } else {
                await signInAnonymously(auth);
            }
        } catch (error) { console.error("Sign in error:", error); }
    }
});

function checkLocalStorageForUsername() {
    const savedName = localStorage.getItem('magic8BallUsername');
    if (savedName) {
        currentUsername = savedName;
        showWelcomeMessage();
    }
}

function showWelcomeMessage() {
    userManagementDiv.style.display = 'none';
    welcomeMessageDiv.style.display = 'block';
    currentUserDisplay.textContent = `Welcome, ${currentUsername}!`;
    gameArea.classList.remove('game-locked');
}

function setUser() {
    const name = usernameInput.value.trim();
    if (name) {
        currentUsername = name;
        localStorage.setItem('magic8BallUsername', name);
        showWelcomeMessage();
    } else {
        alert('Please enter a name.');
    }
}

// --- Firestore Real-time Listeners ---
function setupListeners() {
    if (!currentUser) return;
    
    // Public Feed Listener
    if (unsubscribePublic) unsubscribePublic();
    const publicQuery = query(collection(db, `/artifacts/${appId}/public/data/feed`), orderBy("timestamp", "desc"), limit(50));
    unsubscribePublic = onSnapshot(publicQuery, (snapshot) => {
        if (activeTab === 'public') renderFeed(snapshot.docs);
    });

    // Private History Listener
    if (unsubscribePrivate) unsubscribePrivate();
    const privateQuery = query(collection(db, `/artifacts/${appId}/users/${currentUser.uid}/history`), orderBy("timestamp", "desc"), limit(50));
    unsubscribePrivate = onSnapshot(privateQuery, (snapshot) => {
        if (activeTab === 'private') renderFeed(snapshot.docs);
    });
}

function renderFeed(docs) {
    feedContent.innerHTML = '';
    if (docs.length === 0) {
        feedContent.innerHTML = `<p style="text-align: center; color: #888;">No history yet...</p>`;
    }
    docs.forEach(doc => {
        const item = doc.data();
        const feedItemDiv = document.createElement('div');
        feedItemDiv.className = 'feed-item';
        feedItemDiv.innerHTML = `
            <p class="user">${item.username || 'Anonymous'} asked:</p>
            <p class="question">"${item.question}"</p>
            <p class="feed-answer">${item.answer}</p>
        `;
        feedContent.appendChild(feedItemDiv);
    });
}

// --- Game Logic ---
async function askQuestion() {
    if (eightBall.classList.contains('shake') || !currentUser || !currentUsername) return;
    const questionText = questionInput.value.trim();
    if (questionText === '') {
        alert('Please ask a question!');
        return;
    }
    
    answerDiv.classList.remove('visible');
    eightBall.classList.add('shake');

    const chosenAnswer = answers[Math.floor(Math.random() * answers.length)];
    const dataToSave = {
        question: questionText,
        answer: chosenAnswer,
        timestamp: serverTimestamp(),
        userId: currentUser.uid,
        username: currentUsername
    };

    try {
        // Save to both public feed and private history
        await addDoc(collection(db, `/artifacts/${appId}/public/data/feed`), dataToSave);
        await addDoc(collection(db, `/artifacts/${appId}/users/${currentUser.uid}/history`), dataToSave);
    } catch (error) { console.error("Firestore write error: ", error); }
    
    setTimeout(() => {
        answerDiv.textContent = chosenAnswer;
        answerDiv.classList.add('visible');
        eightBall.classList.remove('shake');
        questionInput.value = '';
    }, 1000);
}

// --- UI Interactions ---
function handleMouseMove(e) {
    const { clientX, clientY } = e;
    const { innerWidth, innerHeight } = window;
    const yRotate = -25 * ((clientX - innerWidth / 2) / innerWidth);
    const xRotate = 25 * ((clientY - innerHeight / 2) / innerHeight);
    eightBall.style.setProperty('--rotateY', `${yRotate}deg`);
    eightBall.style.setProperty('--rotateX', `${xRotate}deg`);
}

function switchTab(tab) {
    activeTab = tab;
    publicFeedTab.classList.toggle('active', tab === 'public');
    privateHistoryTab.classList.toggle('active', tab === 'private');
    // Call setupListeners to immediately fetch and render the correct data for the active tab
    setupListeners();
}

// --- Event Listeners ---
setUserButton.addEventListener('click', setUser);
usernameInput.addEventListener('keyup', (e) => e.key === 'Enter' && setUser());
eightBall.addEventListener('click', askQuestion);
questionInput.addEventListener('keyup', (e) => e.key === 'Enter' && askQuestion());
document.addEventListener('mousemove', handleMouseMove);
publicFeedTab.addEventListener('click', () => switchTab('public'));
privateHistoryTab.addEventListener('click', () => switchTab('private'));
