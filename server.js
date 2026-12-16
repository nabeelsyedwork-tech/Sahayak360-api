
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const Groq = require('groq-sdk');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();

app.use(cors());
app.use(express.json());

// ========================================
// DOCUMENT STORAGE
// ========================================

const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const recordsFile = path.join(__dirname, 'documents.json');

function readDocumentRecords() {
  try {
    if (!fs.existsSync(recordsFile)) return {};

    return JSON.parse(
      fs.readFileSync(recordsFile, 'utf8')
    );
  } catch (error) {
    console.error('Document read error:', error);
    return {};
  }
}

function saveDocumentRecords(records) {
  fs.writeFileSync(
    recordsFile,
    JSON.stringify(records, null, 2)
  );
}

// ========================================
// PROFILE STORAGE
// ========================================

const profileFile = path.join(__dirname, 'profile.json');

function readProfile() {
  try {
    if (!fs.existsSync(profileFile)) return {};

    return JSON.parse(
      fs.readFileSync(profileFile, 'utf8')
    );
  } catch (error) {
    console.error('Profile read error:', error);
    return {};
  }
}

function saveProfile(profile) {
  fs.writeFileSync(
    profileFile,
    JSON.stringify(profile, null, 2)
  );
}

// ========================================
// SETTINGS STORAGE
// ========================================

const settingsFile = path.join(__dirname, 'settings.json');

const defaultSettings = {
  language: 'English',
  voiceResponses: true,
  speechSpeed: 'Normal',
  appearance: 'Light',
  notifications: true,
};

function readSettings() {
  try {
    if (!fs.existsSync(settingsFile)) {
      return { ...defaultSettings };
    }

    const saved = JSON.parse(
      fs.readFileSync(settingsFile, 'utf8')
    );

    return {
      ...defaultSettings,
      ...saved,
    };
  } catch (error) {
    console.error('Settings read error:', error);
    return { ...defaultSettings };
  }
}

function saveSettings(settings) {
  fs.writeFileSync(
    settingsFile,
    JSON.stringify(settings, null, 2)
  );
}

// ========================================
// MULTER CONFIGURATION
// ========================================

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },

  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    cb(
      null,
      `${crypto.randomUUID()}${extension}`
    );
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

// ========================================
// DOCUMENT API
// ========================================

// Get saved documents
app.get('/api/documents', (req, res) => {
  res.json({
    success: true,
    documents: readDocumentRecords(),
  });
});

// Upload document
app.post(
  '/api/documents/upload',
  upload.single('document'),
  (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'Please select a document.',
        });
      }

const { documentId, documentName, documentType } = req.body;

const originalDocumentName =
  typeof documentName === 'string' && documentName.trim()
    ? path.basename(documentName.trim())
    : req.file.originalname;

      if (!documentId) {
        fs.unlinkSync(req.file.path);

        return res.status(400).json({
          success: false,
          message: 'Document ID is required.',
        });
      }

      const records = readDocumentRecords();

      // Remove previous file for this checklist item
      if (records[documentId]?.filename) {
        const oldPath = path.join(
          uploadDir,
          path.basename(records[documentId].filename)
        );

        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }

records[documentId] = {
  documentId,
  documentType: documentType || 'Unknown',
  originalName: originalDocumentName,
  filename: req.file.filename,
  size: req.file.size,
  mimeType: req.file.mimetype,
  uploadedAt: new Date().toISOString(),
};

      saveDocumentRecords(records);

      return res.json({
        success: true,
        message: 'Document uploaded successfully.',
        file: records[documentId],
      });

    } catch (error) {
      console.error('Document upload error:', error);

      return res.status(500).json({
        success: false,
        message: 'Could not save document information.',
      });
    }
  }
);

// ========================================
// PROFILE API
// ========================================

// Get profile
app.get('/api/profile', (req, res) => {
  res.json({
    success: true,
    profile: readProfile(),
  });
});

// Save profile
app.post('/api/profile', (req, res) => {
  try {
    const profile = req.body;

    if (
      !profile ||
      typeof profile !== 'object' ||
      Array.isArray(profile)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid profile information.',
      });
    }

    saveProfile(profile);

    return res.json({
      success: true,
      message: 'Profile saved successfully.',
      profile,
    });

  } catch (error) {
    console.error('Profile save error:', error);

    return res.status(500).json({
      success: false,
      message: 'Could not save profile.',
    });
  }
});

// ========================================
// SETTINGS API
// ========================================

// Get settings
app.get('/api/settings', (req, res) => {
  res.json({
    success: true,
    settings: readSettings(),
  });
});

// Save settings
app.post('/api/settings', (req, res) => {
  try {
    const incoming = req.body;

    if (
      !incoming ||
      typeof incoming !== 'object' ||
      Array.isArray(incoming)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid settings.',
      });
    }

    const allowedLanguages = [
      'English',
      'Hindi',
      'Marathi',
    ];

    const allowedSpeeds = [
      'Slow',
      'Normal',
      'Fast',
    ];

    const allowedAppearances = [
      'Light',
      'Dark',
    ];

    if (
      !allowedLanguages.includes(incoming.language) ||
      !allowedSpeeds.includes(incoming.speechSpeed) ||
      !allowedAppearances.includes(incoming.appearance) ||
      typeof incoming.voiceResponses !== 'boolean' ||
      typeof incoming.notifications !== 'boolean'
    ) {
      return res.status(400).json({
        success: false,
        message: 'One or more settings are invalid.',
      });
    }

    const settings = {
      language: incoming.language,
      voiceResponses: incoming.voiceResponses,
      speechSpeed: incoming.speechSpeed,
      appearance: incoming.appearance,
      notifications: incoming.notifications,
    };

    saveSettings(settings);

    return res.json({
      success: true,
      message: 'Settings saved successfully.',
      settings,
    });

  } catch (error) {
    console.error('Settings save error:', error);

    return res.status(500).json({
      success: false,
      message: 'Could not save settings.',
    });
  }
});

// ========================================
// HEALTH CHECK
// ========================================

app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Sahayak 360 backend is running',
  });
});

// ========================================
// GROQ AI CONFIGURATION
// ========================================

if (!process.env.GROQ_API_KEY) {
  throw new Error(
    'GROQ_API_KEY is missing from backend/.env'
  );
}

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});


// ========================================
// CITIZEN CONTEXT FOR AI
// ========================================

function buildCitizenContext() {
const savedProfile = readProfile();

// Support both plain profile JSON and API-wrapped profile JSON.
const profile = savedProfile.profile || savedProfile;
  const documents = readDocumentRecords();
  console.log('AI PROFILE:', profile);
console.log('AI DOCUMENTS:', readDocumentRecords());

  // Only include profile information useful for scheme discovery.
  const citizenProfile = {
    fullName: profile.fullName?.trim() || null,
    dateOfBirth: profile.dateOfBirth || null,
    gender: profile.gender || null,
    state: profile.state || null,
    district: profile.district || null,
    city: profile.city?.trim() || null,
    occupation: profile.occupation || null,
    annualIncome: profile.annualIncome || null,
    familyMembers: profile.familyMembers || null,
  };

  // Fallback names support documents uploaded before documentType
  // was added to the upload API.
  const documentTypeById = {
    '1': 'Aadhaar Card',
    '2': 'PAN Card',
    '3': 'Income Certificate',
    '4': 'Domicile Certificate',
    '5': 'Ration Card',
    '6': 'Bank Passbook',
    '7': 'Passport Size Photograph',
  };

  const uploadedDocuments = Object.entries(documents).map(
    ([documentId, document]) => ({
      documentId,
      documentType:
        document.documentType ||
        documentTypeById[documentId] ||
        'Unknown Document',
      fileName: document.originalName || 'Unknown filename',
      uploadedAt: document.uploadedAt || null,
    })
  );

  return {
    citizenProfile,
    uploadedDocuments,
  };
}


// ========================================
// AI CHAT API
// ========================================

app.post('/api/chat', async (req, res) => {
  console.log(
  'FRONTEND CONTEXT RECEIVED:',
  JSON.stringify(req.body.citizenContext, null, 2)
);
  try {
const {
  message,
  language = 'English',
  citizenContext: frontendContext,
} = req.body;

console.log(
  'FRONTEND CONTEXT RECEIVED:',
  JSON.stringify(frontendContext, null, 2)
);

    if (
      !message ||
      typeof message !== 'string' ||
      !message.trim()
    ) {
      return res.status(400).json({
        success: false,
        error: 'A valid message is required',
      });
    }

    if (message.length > 3000) {
      return res.status(400).json({
        success: false,
        error: 'Message is too long',
      });
    }
// Use frontend context when provided.
// Fall back to backend JSON storage otherwise.
const savedProfile = readProfile();
const savedDocuments = readDocumentRecords();

const profile =
  frontendContext?.profile || savedProfile.profile || savedProfile;

const documentRecords =
  frontendContext?.documents || savedDocuments;

const documentTypeById = {
  '1': 'Aadhaar Card',
  '2': 'PAN Card',
  '3': 'Income Certificate',
  '4': 'Domicile Certificate',
  '5': 'Ration Card',
  '6': 'Bank Passbook',
  '7': 'Passport Size Photograph',
};

const uploadedDocuments = Object.entries(documentRecords).map(
  ([documentId, doc]) => ({
    documentId,
    documentType:
      doc.documentType ||
      documentTypeById[documentId] ||
      'Unknown Document',
    fileName: doc.originalName || 'Unknown filename',
  })
);

const citizenContext = {
  citizenProfile: {
    fullName: profile.fullName?.trim() || null,
    dateOfBirth: profile.dateOfBirth || null,
    gender: profile.gender || null,
    state: profile.state || null,
    district: profile.district || null,
    city: profile.city?.trim() || null,
    occupation: profile.occupation || null,
    annualIncome: profile.annualIncome || null,
    familyMembers: profile.familyMembers || null,
  },
  uploadedDocuments,
};

console.log(
  'FINAL AI CONTEXT:',
  JSON.stringify(citizenContext, null, 2)
);
    const completion = await groq.chat.completions.create({
      model: 'openai/gpt-oss-120b',

      messages: [
        {
          role: 'system',
          content: `You are Sahayak 360, a friendly Indian public welfare scheme discovery assistant.

CITIZEN PROFILE AND UPLOADED DOCUMENTS:
${JSON.stringify(citizenContext, null, 2)}

IMPORTANT RULES:
- Use the citizen profile above when answering questions about the citizen.
- The citizen's name is stored in citizenProfile.fullName.
- If fullName is available, answer with that exact name.
- If fullName is null or empty, clearly say that the name is not available in the saved profile.
- Never leave incomplete sentences such as "Your name is".
- Use uploadedDocuments to answer whether a document has been uploaded.
- Match documentType when answering questions such as "Have I uploaded my PAN Card?"
- If a matching document exists in uploadedDocuments, confirm that it is recorded as uploaded.
- If no matching document exists, say it is not currently listed as uploaded.
- Never claim to have verified the contents, authenticity, or validity of an uploaded file.
- Never invent personal information or document records.
- Do not reveal mobile numbers or other sensitive identifiers.
- Use profile information to help discover relevant government welfare schemes.
- Ask one clear follow-up question at a time.
- Never guarantee scheme eligibility or approval.
- Never invent scheme details, eligibility rules, benefits, or deadlines.
- If reliable scheme information is unavailable, say so.

Respond in ${language}.
Keep responses concise, friendly, and easy to understand.`

        },
        {
          role: 'user',
          content: message.trim(),
        },
      ],

      temperature: 0.5,
      max_completion_tokens: 500,
    });

    const reply =
      completion.choices[0]?.message?.content || '';

    return res.json({
      success: true,
      reply,
      language,
      model: completion.model,
    });

  } catch (error) {
    console.error('Groq API error:', {
      message: error.message,
      status: error.status,
      code: error.code,
    });

    return res.status(500).json({
      success: false,
      error: 'AI service request failed',
    });
  }
});

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use((err, req, res, next) => {
  console.error('Server error:', err.message);

  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }

  return res.status(500).json({
    success: false,
    message: err.message || 'Internal server error.',
  });
});

// ========================================
// START SERVER
// ========================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log('=================================');
  console.log('SAHAYAK 360 BACKEND RUNNING');
  console.log(`Port: ${PORT}`);
  console.log('Document API: /api/documents');
  console.log('Profile API: /api/profile');
  console.log('Settings API: /api/settings');
  console.log('Chat API: /api/chat');
  console.log('=================================');
});
