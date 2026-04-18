const express = require('express');
const axios = require('axios');
const cors = require('cors');
const { GoogleGenerativeAI } = require("@google/generative-ai");

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// API Keys
const GEMINI_API_KEY = 'AIzaSyAAV5oXYvd4TqTsIlKeixlo6032osciGdM';
const NEWSDATA_API_KEY = 'pub_57f42bdc1f2049c3a05e79c5686982b4';

// Initialize Gemini
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

app.get('/verify-news', async (req, res) => {
    const userNews = req.query.text;
    if (!userNews) return res.status(400).json({ error: "No text provided" });

    try {
        // STEP 1: Fetch live context from NewsData.io
        const searchQuery = userNews.split(' ').slice(0, 6).join(' ');
        const newsResponse = await axios.get(`https://newsdata.io/api/1/latest`, {
            params: { 
                apikey: NEWSDATA_API_KEY, 
                q: searchQuery, 
                language: 'en',
                image: 1 
            }
        });
        
        const articles = newsResponse.data.results || [];
        const contextHeadlines = articles.map(a => a.title).join(" | ");

        // STEP 2: Construct the Gemini Prompt
        const prompt = `
            You are a highly accurate News Verification AI. 
            User News Headline: "${userNews}"
            Search Context: "${contextHeadlines}"
            
            Task: Compare the User News with the Search Context and your own knowledge.
            Return a JSON object only. No conversational text.
            Structure:
            {
                "realProbability": <number 0-100>,
                "verdict": "Likely REAL" or "Likely FAKE",
                "reason": "One sentence explaining why"
            }
        `;

        // STEP 3: Call Gemini API
        const result = await model.generateContent(prompt);
        const geminiText = result.response.text();
        
        // Clean JSON formatting if Gemini wraps it in ```json blocks
        const cleanedJson = geminiText.replace(/```json|```/g, "").trim();
        const analysis = JSON.parse(cleanedJson);

        // STEP 4: Send the combined response to React
        res.json({
            analysis: {
                realProbability: analysis.realProbability + "%",
                fakeProbability: (100 - analysis.realProbability) + "%",
                verdict: analysis.verdict,
                reason: analysis.reason // New field for your UI
            },
            relatedArticles: articles.map(a => ({
                title: a.title,
                url: a.link, 
                source: a.source_id || "Unknown Source",
                image: a.image_url 
            }))
        });

    } catch (error) {
        console.error("Verification Error:", error);
        res.status(500).json({ error: "API Failure", details: error.message });
    }
});

app.listen(PORT, () => console.log(`🚀 News Verifier running on http://localhost:${PORT}`));