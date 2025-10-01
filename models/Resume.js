const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    
    // Personal Information
    personalInfo: {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: [100, 'Name cannot exceed 100 characters']
        },
        title: {
            type: String,
            trim: true,
            maxlength: [100, 'Title cannot exceed 100 characters']
        },
        email: {
            type: String,
            trim: true,
            maxlength: [100, 'Email cannot exceed 100 characters']
        },
        phone: {
            type: String,
            trim: true,
            maxlength: [20, 'Phone cannot exceed 20 characters']
        },
        address: {
            type: String,
            trim: true,
            maxlength: [200, 'Address cannot exceed 200 characters']
        },
        linkedin: {
            type: String,
            trim: true,
            maxlength: [200, 'LinkedIn URL cannot exceed 200 characters']
        },
        github: {
            type: String,
            trim: true,
            maxlength: [200, 'GitHub URL cannot exceed 200 characters']
        },
        summary: {
            type: String,
            trim: true,
            maxlength: [1000, 'Summary cannot exceed 1000 characters']
        },
        profileImage: {
            type: String,
            trim: true
        }
    },
    
    // Work Experience
    experiences: [{
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: [100, 'Job title cannot exceed 100 characters']
        },
        company: {
            type: String,
            required: true,
            trim: true,
            maxlength: [100, 'Company name cannot exceed 100 characters']
        },
        duration: {
            type: String,
            required: true,
            trim: true,
            maxlength: [50, 'Duration cannot exceed 50 characters']
        },
        description: {
            type: String,
            trim: true,
            maxlength: [1000, 'Description cannot exceed 1000 characters']
        },
        startDate: {
            type: Date
        },
        endDate: {
            type: Date
        },
        isCurrent: {
            type: Boolean,
            default: false
        }
    }],
    
    // Education
    education: [{
        degree: {
            type: String,
            required: true,
            trim: true,
            maxlength: [100, 'Degree cannot exceed 100 characters']
        },
        institution: {
            type: String,
            required: true,
            trim: true,
            maxlength: [100, 'Institution name cannot exceed 100 characters']
        },
        year: {
            type: String,
            required: true,
            trim: true,
            maxlength: [20, 'Year cannot exceed 20 characters']
        },
        description: {
            type: String,
            trim: true,
            maxlength: [500, 'Description cannot exceed 500 characters']
        },
        gpa: {
            type: String,
            trim: true,
            maxlength: [10, 'GPA cannot exceed 10 characters']
        }
    }],
    
    // Skills
    skills: [{
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: [50, 'Skill name cannot exceed 50 characters']
        },
        level: {
            type: String,
            required: true,
            enum: ['Beginner', 'Intermediate', 'Advanced', 'Expert'],
            default: 'Beginner'
        },
        category: {
            type: String,
            trim: true,
            maxlength: [50, 'Category cannot exceed 50 characters']
        }
    }],
    
    // Projects
    projects: [{
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: [100, 'Project name cannot exceed 100 characters']
        },
        description: {
            type: String,
            trim: true,
            maxlength: [1000, 'Description cannot exceed 1000 characters']
        },
        technologies: {
            type: String,
            trim: true,
            maxlength: [200, 'Technologies cannot exceed 200 characters']
        },
        url: {
            type: String,
            trim: true,
            maxlength: [200, 'URL cannot exceed 200 characters']
        },
        startDate: {
            type: Date
        },
        endDate: {
            type: Date
        }
    }],
    
    // Certifications
    certifications: [{
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: [100, 'Certification name cannot exceed 100 characters']
        },
        issuer: {
            type: String,
            required: true,
            trim: true,
            maxlength: [100, 'Issuer cannot exceed 100 characters']
        },
        date: {
            type: String,
            required: true,
            trim: true,
            maxlength: [20, 'Date cannot exceed 20 characters']
        },
        credentialId: {
            type: String,
            trim: true,
            maxlength: [50, 'Credential ID cannot exceed 50 characters']
        },
        url: {
            type: String,
            trim: true,
            maxlength: [200, 'URL cannot exceed 200 characters']
        }
    }],
    
    // Languages
    languages: [{
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: [50, 'Language name cannot exceed 50 characters']
        },
        level: {
            type: String,
            required: true,
            enum: ['Beginner', 'Intermediate', 'Advanced', 'Native'],
            default: 'Beginner'
        }
    }],
    
    // Resume Settings
    settings: {
        template: {
            type: String,
            default: 'modern',
            enum: ['modern', 'classic', 'creative', 'minimal', 'executive', 'tech']
        },
        isPublic: {
            type: Boolean,
            default: false
        },
        showProfileImage: {
            type: Boolean,
            default: true
        },
        showContactInfo: {
            type: Boolean,
            default: true
        }
    },
    
    // Metadata
    isActive: {
        type: Boolean,
        default: true
    },
    
    lastUpdated: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Indexes for better performance
resumeSchema.index({ userId: 1, isActive: 1 });
resumeSchema.index({ 'settings.isPublic': 1, createdAt: -1 });
resumeSchema.index({ lastUpdated: -1 });

// Static method to get resume by user ID
resumeSchema.statics.getResumeByUserId = async function(userId) {
    try {
        const resume = await this.findOne({ userId, isActive: true });
        return resume;
    } catch (error) {
        console.error('Error getting resume by user ID:', error);
        throw error;
    }
};

// Static method to create or update resume
resumeSchema.statics.createOrUpdateResume = async function(userId, resumeData) {
    try {
        const existingResume = await this.findOne({ userId, isActive: true });
        
        if (existingResume) {
            // Update existing resume
            Object.keys(resumeData).forEach(key => {
                if (resumeData[key] !== undefined) {
                    existingResume[key] = resumeData[key];
                }
            });
            existingResume.lastUpdated = new Date();
            await existingResume.save();
            return existingResume;
        } else {
            // Create new resume
            const newResume = new this({
                userId,
                ...resumeData,
                lastUpdated: new Date()
            });
            await newResume.save();
            return newResume;
        }
    } catch (error) {
        console.error('Error creating or updating resume:', error);
        throw error;
    }
};

// Method to get resume summary
resumeSchema.methods.getSummary = function() {
    return {
        id: this._id,
        userId: this.userId,
        personalInfo: this.personalInfo,
        experiencesCount: this.experiences.length,
        educationCount: this.education.length,
        skillsCount: this.skills.length,
        projectsCount: this.projects.length,
        certificationsCount: this.certifications.length,
        languagesCount: this.languages.length,
        template: this.settings.template,
        isPublic: this.settings.isPublic,
        lastUpdated: this.lastUpdated,
        createdAt: this.createdAt
    };
};

module.exports = mongoose.model('Resume', resumeSchema);
