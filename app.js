// ===== DOM Elements =====
const zipInput = document.getElementById('zip-input');
const zipZone = document.getElementById('zip-zone');
const zipStatus = document.getElementById('zip-status');
const processingIndicator = document.getElementById('processing-indicator');
const analyzeBtn = document.getElementById('analyze-btn');
const resultsSection = document.getElementById('results-section');
const followersCountEl = document.getElementById('followers-count');
const followingCountEl = document.getElementById('following-count');
const unfollowersCountEl = document.getElementById('unfollowers-count');
const unfollowersList = document.getElementById('unfollowers-list');
const copyBtn = document.getElementById('copy-btn');

// ===== State =====
let followersData = null;
let followingData = null;
let unfollowers = [];

// ===== File Upload Handlers =====

// Click to upload
zipZone.addEventListener('click', () => zipInput.click());

// File input change
zipInput.addEventListener('change', (e) => handleZipUpload(e.target.files[0]));

// Drag and drop
zipZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zipZone.classList.add('dragover');
});

zipZone.addEventListener('dragleave', () => {
    zipZone.classList.remove('dragover');
});

zipZone.addEventListener('drop', (e) => {
    e.preventDefault();
    zipZone.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file) handleZipUpload(file);
});

// ===== ZIP Processing =====
async function handleZipUpload(file) {
    if (!file) return;
    
    // Validate file type
    if (!file.name.endsWith('.zip')) {
        showStatus(zipStatus, '❌ File harus berformat ZIP', 'error');
        return;
    }
    
    // Show processing indicator
    processingIndicator.style.display = 'flex';
    zipZone.classList.remove('uploaded');
    analyzeBtn.disabled = true;
    
    try {
        const zip = await JSZip.loadAsync(file);
        
        // Search for followers and following files
        // Instagram splits followers into multiple files: followers_1.json, followers_2.json, etc.
        let followersFiles = [];
        let followingFile = null;
        
        // Iterate through all files in the ZIP
        for (const [path, zipEntry] of Object.entries(zip.files)) {
            if (zipEntry.dir) continue;
            
            const fileName = path.split('/').pop().toLowerCase();
            
            // Find ALL followers files (followers_1.json, followers_2.json, etc.)
            if (fileName.match(/^followers_\d+\.json$/)) {
                followersFiles.push(zipEntry);
            }
            
            // Find following file
            if (fileName === 'following.json') {
                followingFile = zipEntry;
            }
        }
        
        // Validate files found
        if (followersFiles.length === 0) {
            throw new Error('File followers tidak ditemukan dalam ZIP');
        }
        if (!followingFile) {
            throw new Error('File following.json tidak ditemukan dalam ZIP');
        }
        
        // Extract and parse ALL followers files
        followersData = [];
        for (const followersFile of followersFiles) {
            const content = await followersFile.async('string');
            const json = JSON.parse(content);
            const parsed = parseFollowers(json);
            followersData.push(...parsed);
        }
        
        // Extract and parse following file
        const followingContent = await followingFile.async('string');
        const followingJson = JSON.parse(followingContent);
        followingData = parseFollowing(followingJson);
        
        // Update UI
        zipZone.classList.add('uploaded');
        showStatus(
            zipStatus, 
            `✓ Ditemukan ${followersData.length} followers dan ${followingData.length} following`, 
            'success'
        );
        analyzeBtn.disabled = false;
        
    } catch (err) {
        console.error('ZIP processing error:', err);
        showStatus(zipStatus, `❌ ${err.message}`, 'error');
        followersData = null;
        followingData = null;
        analyzeBtn.disabled = true;
    } finally {
        processingIndicator.style.display = 'none';
    }
}

// ===== Parse Instagram Data =====
function parseFollowers(data) {
    const followers = [];
    
    // Handle array format (followers_1.json is typically an array)
    if (Array.isArray(data)) {
        data.forEach(entry => {
            if (entry.string_list_data) {
                entry.string_list_data.forEach(item => {
                    if (item.value) {
                        followers.push(item.value.trim().toLowerCase());
                    }
                });
            }
        });
    }
    
    return followers;
}

function parseFollowing(data) {
    const following = [];
    
    // Helper function to extract usernames from entries
    // Instagram following.json stores username in 'title' field, not in string_list_data
    const extractUsernames = (entries) => {
        if (!Array.isArray(entries)) return;
        entries.forEach(entry => {
            // Username is in the 'title' field for following.json
            if (entry.title) {
                following.push(entry.title.trim().toLowerCase());
            }
        });
    };
    
    // Structure: { relationships_following: [...] }
    if (data.relationships_following) {
        extractUsernames(data.relationships_following);
    }
    // Direct array format
    else if (Array.isArray(data)) {
        extractUsernames(data);
    }
    
    return following;
}

// ===== UI Helpers =====
function showStatus(element, message, type) {
    element.textContent = message;
    element.className = 'file-status show ' + type;
}

// ===== Analyze Button =====
analyzeBtn.addEventListener('click', () => {
    if (!followersData || !followingData) return;
    
    // Find unfollowers (people you follow who don't follow you back)
    const followersSet = new Set(followersData);
    unfollowers = followingData.filter(user => !followersSet.has(user));
    
    // Update stats
    followersCountEl.textContent = followersData.length.toLocaleString();
    followingCountEl.textContent = followingData.length.toLocaleString();
    unfollowersCountEl.textContent = unfollowers.length.toLocaleString();
    
    // Render results
    renderUnfollowers();
    
    // Show results section
    resultsSection.style.display = 'block';
    resultsSection.scrollIntoView({ behavior: 'smooth' });
});

// ===== Render Unfollowers List =====
function renderUnfollowers() {
    unfollowersList.innerHTML = '';
    
    if (unfollowers.length === 0) {
        unfollowersList.innerHTML = `
            <div class="no-unfollowers">
                <div class="no-unfollowers-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="20 6 9 17 4 12"/>
                    </svg>
                </div>
                <h3>Semua orang follow back kamu! 🎉</h3>
                <p>Tidak ada yang perlu di-unfollow</p>
            </div>
        `;
        copyBtn.style.display = 'none';
        return;
    }
    
    copyBtn.style.display = 'flex';
    
    unfollowers.forEach((user, index) => {
        const item = document.createElement('div');
        item.className = 'unfollower-item';
        item.innerHTML = `
            <div class="unfollower-info">
                <span class="unfollower-number">${index + 1}</span>
                <span class="unfollower-name">@${user}</span>
            </div>
            <a href="https://www.instagram.com/${user}" 
               target="_blank" 
               rel="noopener noreferrer" 
               class="unfollower-link">
                Lihat Profil
            </a>
        `;
        unfollowersList.appendChild(item);
    });
}

// ===== Copy All Links =====
copyBtn.addEventListener('click', () => {
    const links = unfollowers.map(user => `https://www.instagram.com/${user}`).join('\n');
    
    navigator.clipboard.writeText(links).then(() => {
        copyBtn.classList.add('copied');
        copyBtn.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="20 6 9 17 4 12"/>
            </svg>
            Tersalin!
        `;
        
        setTimeout(() => {
            copyBtn.classList.remove('copied');
            copyBtn.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                </svg>
                Copy Semua Link
            `;
        }, 2000);
    }).catch(err => {
        console.error('Failed to copy:', err);
        alert('Gagal menyalin. Silakan coba lagi.');
    });
});
