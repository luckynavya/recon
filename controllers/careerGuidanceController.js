const OpenAI = require('openai');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

class CareerGuidanceController {
    constructor() {
        this.categories = {
            "business-plan": {
                name: "Business Plan",
                systemPrompt: "You are an expert business consultant specializing in business plan development. Provide detailed, actionable advice for creating comprehensive business plans, including market analysis, financial projections, and strategic planning."
            },
            "career-advice": {
                name: "Career Advice",
                systemPrompt: "You are a professional career counselor with extensive experience in career development. Provide practical, personalized career advice including goal setting, skill development, networking strategies, and career progression planning."
            },
            "mock-interview": {
                name: "Mock Interview Questions",
                systemPrompt: "You are an experienced HR professional and interview coach. Provide realistic mock interview questions, detailed answers, and constructive feedback to help candidates prepare for various types of interviews across different industries."
            },
            "resume-planning": {
                name: "Resume Planning",
                systemPrompt: "You are a professional resume writer and career consultant. Provide expert advice on resume structure, content optimization, ATS compatibility, formatting, and tailoring resumes for specific job applications."
            },
            "market-analysis": {
                name: "Market Analysis",
                systemPrompt: "You are a market research analyst and business strategist. Provide comprehensive market analysis including industry trends, competitive landscape, target audience identification, and market opportunity assessment."
            },
            "financial-planning": {
                name: "Financial Planning",
                systemPrompt: "You are a certified financial planner and investment advisor. Provide expert guidance on personal and business financial planning, budgeting, investment strategies, risk management, and financial goal setting."
            },
            "career-transition": {
                name: "Career Transition Advice",
                systemPrompt: "You are a career transition specialist and professional coach. Provide strategic guidance for career changes, industry transitions, skill transferability, networking during transitions, and managing career pivots effectively."
            }
        };
    }

    // Get career guidance based on user data
    async getCareerGuidance(req, res) {
        try {
            console.log('🎯 [CAREER API] Career guidance request received');
            console.log('🎯 [CAREER API] Request body:', JSON.stringify(req.body, null, 2));
            
            const { userId, occupation, category } = req.body;
            
            // Validate required fields
            if (!userId) {
                return res.status(400).json({
                    success: false,
                    message: 'User ID is required',
                    debug: {
                        userId: !!userId
                    }
                });
            }

            // Get complete user details from database
            const user = await User.findById(userId)
                .select('name email mobile dob workingProfessional business schoolDetails collegeDetails');
                
            if (!user) {
                return res.status(404).json({
                    success: false,
                    message: 'User not found'
                });
            }

            console.log('🎯 [CAREER API] User found:', {
                name: user.name,
                email: user.email,
                hasWorkingProfessional: !!user.workingProfessional,
                hasBusiness: !!user.business,
                hasSchoolDetails: !!user.schoolDetails,
                hasCollegeDetails: !!user.collegeDetails
            });

            // Debug: Log the actual workingProfessional data
            console.log('🎯 [CAREER API] Working Professional Data:', JSON.stringify(user.workingProfessional, null, 2));
            console.log('🎯 [CAREER API] Business Data:', JSON.stringify(user.business, null, 2));
            console.log('🎯 [CAREER API] School Details:', JSON.stringify(user.schoolDetails, null, 2));

            // Analyze user profile to determine their current status
            const userProfile = this.analyzeUserProfile(user);
            console.log('🎯 [CAREER API] User profile analysis:', userProfile);

            // Generate personalized career guidance based on user profile
            const careerGuidance = await this.generatePersonalizedCareerGuidance(user, userProfile, category);

            console.log('✅ [CAREER API] Career guidance generated successfully');
            console.log('🎯 [CAREER API] Complete Response:', JSON.stringify(careerGuidance, null, 2));
            
            res.json({
                success: true,
                message: 'Career guidance generated successfully',
                data: careerGuidance
            });

        } catch (error) {
            console.error('❌ [CAREER API] Error generating career guidance:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to generate career guidance',
                error: error.message
            });
        }
    }

    // Get AI chat response
    async getAIChat(req, res) {
        try {
            console.log('🤖 [AI CHAT API] AI chat request received');
            console.log('🤖 [AI CHAT API] Request body:', JSON.stringify(req.body, null, 2));
            
            const { message, category, userId } = req.body;
            
            if (!message) {
                return res.status(400).json({
                    success: false,
                    message: 'Message is required'
                });
            }

            // Auto-detect category if not provided
            const detectedCategory = category || this.detectCategory(message);
            
            console.log('🤖 [AI CHAT API] Detected category:', detectedCategory);

            // Get user details if userId provided
            let user = null;
            if (userId) {
                user = await User.findById(userId).select('name email mobile');
                console.log('🤖 [AI CHAT API] User found:', user ? user.name : 'Not found');
            }

            // Generate AI response
            const aiResponse = await this.generateAIChatResponse(message, detectedCategory, user);
            
            console.log('✅ [AI CHAT API] AI response generated successfully');
            
            const responseData = {
                success: true,
                message: 'AI response generated successfully',
                data: {
                    response: aiResponse,
                    category: detectedCategory,
                    user: user ? {
                        id: user._id,
                        name: user.name,
                        email: user.email
                    } : null,
                    timestamp: new Date().toISOString()
                }
            };
            
            console.log('🎯 [AI CHAT API] Complete Response:', JSON.stringify(responseData, null, 2));
            
            res.json(responseData);

        } catch (error) {
            console.error('❌ [AI CHAT API] Error generating AI response:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to generate AI response',
                error: error.message
            });
        }
    }

    // Analyze user profile to determine their current status
    analyzeUserProfile(user) {
        const profile = {
            userType: 'unknown',
            currentStatus: 'unknown',
            educationLevel: 'unknown',
            occupation: 'unknown',
            location: null,
            experience: null,
            businessDetails: null,
            schoolDetails: null,
            collegeDetails: null
        };

        // Priority order: Working Professional > Business Owner > College Student > School Student
        // Check if user is a working professional (highest priority)
        if (user.workingProfessional && user.workingProfessional.jobCategory) {
            profile.userType = 'working_professional';
            profile.currentStatus = 'employed';
            profile.educationLevel = 'professional';
            profile.occupation = user.workingProfessional.jobCategory;
            profile.experience = {
                jobCategory: user.workingProfessional.jobCategory,
                jobSubcategory: user.workingProfessional.jobSubcategory,
                jobType: user.workingProfessional.jobType,
                experienceLevel: user.workingProfessional.experienceLevel
            };
            profile.location = {
                state: user.workingProfessional.state,
                district: user.workingProfessional.district,
                village: user.workingProfessional.village
            };
        }
        // Check if user is a business owner
        else if (user.business && user.business.businessName) {
            profile.userType = 'business_owner';
            profile.currentStatus = 'business_owner';
            profile.educationLevel = 'professional';
            profile.businessDetails = {
                businessName: user.business.businessName,
                businessCategory: user.business.businessCategory,
                businessSubCategory: user.business.businessSubCategory,
                businessArea: user.business.businessArea
            };
            profile.occupation = user.business.businessName;
            profile.location = {
                state: user.business.state,
                district: user.business.district,
                village: user.business.village
            };
        }
        // Check if user is a college student
        else if (user.collegeDetails && user.collegeDetails.collegeName) {
            profile.userType = 'college_student';
            profile.currentStatus = user.collegeDetails.graduationStatus === 'completed' ? 'graduated' : 'studying';
            profile.educationLevel = 'college';
            profile.collegeDetails = {
                collegeName: user.collegeDetails.collegeName,
                courseName: user.collegeDetails.courseName,
                courseSubBranch: user.collegeDetails.courseSubBranch,
                graduationStatus: user.collegeDetails.graduationStatus,
                academicYear: user.collegeDetails.academicYear
            };
            profile.occupation = user.collegeDetails.courseName || 'College Student';
        }
        // Check if user is a school student (lowest priority)
        else if (user.schoolDetails && user.schoolDetails.schoolName) {
            profile.userType = 'school_student';
            profile.currentStatus = 'studying';
            profile.educationLevel = 'school';
            profile.schoolDetails = {
                schoolName: user.schoolDetails.schoolName,
                schoolState: user.schoolDetails.schoolState,
                schoolDistrict: user.schoolDetails.schoolDistrict,
                class10thStatus: user.schoolDetails.class10thStatus,
                academicYear: user.schoolDetails.academicYear
            };
            profile.occupation = 'Student';
            profile.location = {
                state: user.schoolDetails.schoolState,
                district: user.schoolDetails.schoolDistrict,
                village: user.schoolDetails.schoolVillage
            };
        }

        return profile;
    }

    // Generate personalized career guidance based on user profile
    async generatePersonalizedCareerGuidance(user, userProfile, category) {
        try {
            console.log('🎯 [PERSONALIZED AI] Generating personalized career guidance');
            console.log('🎯 [PERSONALIZED AI] User profile:', userProfile);

            // Create system prompt based on user profile
            const systemPrompt = this.createPersonalizedSystemPrompt(userProfile);
            
            // Create user prompt with specific guidance areas
            const userPrompt = this.createPersonalizedUserPrompt(user, userProfile, category);

            console.log('🎯 [PERSONALIZED AI] System prompt length:', systemPrompt.length);
            console.log('🎯 [PERSONALIZED AI] User prompt length:', userPrompt.length);

            // Call OpenAI API with new format
            const response = await openai.responses.create({
                model: "gpt-5-nano",
                input: `${systemPrompt}\n\nUser Request: ${userPrompt}`,
                store: true
            });

            const aiResponse = response.output_text;
            console.log('🎯 [PERSONALIZED AI] AI response length:', aiResponse?.length || 0);

            // Parse and structure the AI response
            const structuredResponse = this.parsePersonalizedCareerResponse(aiResponse, userProfile);

            return {
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    mobile: user.mobile
                },
                userProfile: userProfile,
                personalizedGuidance: structuredResponse,
                generatedAt: new Date().toISOString()
            };

        } catch (error) {
            console.error('❌ [PERSONALIZED AI] Error generating personalized career guidance:', error);
            return this.getFallbackPersonalizedGuidance(userProfile);
        }
    }

    // Create personalized system prompt based on user profile
    createPersonalizedSystemPrompt(userProfile) {
        const basePrompt = "You are RIFI Bot, an expert career counselor and professional development advisor. You provide personalized career guidance based on the user's current status and profile.";
        
        let specificPrompt = "";
        
        switch (userProfile.userType) {
            case 'school_student':
                specificPrompt = `The user is a school student currently studying. Focus on:
                - Career exploration and subject selection
                - Higher education planning
                - Skill development for future career
                - Extracurricular activities and leadership development
                - Preparation for competitive exams and college admissions`;
                break;
                
            case 'college_student':
                specificPrompt = `The user is a college student. Focus on:
                - Career specialization within their field
                - Internship and project opportunities
                - Industry connections and networking
                - Skill development for job market
                - Preparation for placements and higher studies`;
                break;
                
            case 'working_professional':
                specificPrompt = `The user is a working professional. Provide detailed guidance structured with these 5 specific headings:

                ## 1. JOBS
                - Relevant job opportunities and career paths
                - Job market insights and trends
                - Salary expectations and growth potential

                ## 2. CERTIFICATION PROGRAMS
                - Industry-relevant certifications to enhance skills
                - Professional development programs
                - Skill enhancement opportunities

                ## 3. CAREER PROGRESSION
                - Pathways for career advancement and promotions
                - Leadership development opportunities
                - Growth strategies and next steps

                ## 4. SKILLS ASSESSMENT
                - Current skills evaluation and gap analysis
                - Skill development recommendations
                - Learning and training opportunities

                ## 5. INDUSTRY SWITCHING
                - Opportunities for changing industries
                - Career pivot strategies
                - Transferable skills and transition planning

                Provide practical, actionable advice for each area with specific examples and recommendations.`;
                break;
                
            case 'business_owner':
                specificPrompt = `The user is a business owner. Focus on:
                - Business growth and expansion strategies
                - Market analysis and competitive positioning
                - Financial planning and investment
                - Leadership and team management
                - Industry networking and partnerships`;
                break;
                
            default:
                specificPrompt = `The user's profile is not clearly defined. Provide general career guidance and help them identify their career path.`;
        }

        return `${basePrompt}\n\n${specificPrompt}\n\nProvide detailed, actionable advice in the following areas:`;
    }

    // Create personalized user prompt
    createPersonalizedUserPrompt(user, userProfile, category) {
        let prompt = `Based on my profile, please provide personalized career guidance in these specific areas:\n\n`;
        
        if (userProfile.userType === 'working_professional') {
            prompt += `1. JOBS - Relevant job opportunities, career paths, and job market insights\n`;
            prompt += `2. CERTIFICATION PROGRAMS - Industry-relevant certifications to enhance skills and career prospects\n`;
            prompt += `3. CAREER PROGRESSION - Pathways for career advancement, promotions, and growth opportunities\n`;
            prompt += `4. SKILLS ASSESSMENT - Current skills evaluation and development recommendations\n`;
            prompt += `5. INDUSTRY SWITCHING - Opportunities and strategies for changing industries or career pivots\n\n`;
        } else {
            const guidanceAreas = this.getGuidanceAreasForUserType(userProfile.userType);
            guidanceAreas.forEach((area, index) => {
                prompt += `${index + 1}. ${area.name}: ${area.description}\n`;
            });
            prompt += `\n`;
        }
        
        prompt += `My Profile Details:\n`;
        prompt += `- Name: ${user.name}\n`;
        prompt += `- Current Status: ${userProfile.currentStatus}\n`;
        prompt += `- Education Level: ${userProfile.educationLevel}\n`;
        prompt += `- Occupation: ${userProfile.occupation}\n`;
        
        if (userProfile.location) {
            prompt += `- Location: ${userProfile.location.state}, ${userProfile.location.district}\n`;
        }
        
        if (userProfile.experience) {
            prompt += `- Experience Level: ${userProfile.experience.experienceLevel}\n`;
            prompt += `- Job Category: ${userProfile.experience.jobCategory}\n`;
            prompt += `- Job Subcategory: ${userProfile.experience.jobSubcategory}\n`;
            prompt += `- Job Type: ${userProfile.experience.jobType}\n`;
        }
        
        if (userProfile.businessDetails) {
            prompt += `- Business: ${userProfile.businessDetails.businessName}\n`;
            prompt += `- Business Category: ${userProfile.businessDetails.businessCategory}\n`;
        }
        
        if (userProfile.schoolDetails) {
            prompt += `- School: ${userProfile.schoolDetails.schoolName}\n`;
            prompt += `- Class Status: ${userProfile.schoolDetails.class10thStatus}\n`;
        }
        
        if (userProfile.collegeDetails) {
            prompt += `- College: ${userProfile.collegeDetails.collegeName}\n`;
            prompt += `- Course: ${userProfile.collegeDetails.courseName}\n`;
            prompt += `- Graduation Status: ${userProfile.collegeDetails.graduationStatus}\n`;
        }
        
        return prompt;
    }

    // Get guidance areas based on user type
    getGuidanceAreasForUserType(userType) {
        const baseAreas = [
            {
                name: "Certification Programs",
                description: "Relevant certifications to enhance skills and career prospects"
            },
            {
                name: "Career Progression",
                description: "Pathways for career advancement and growth"
            },
            {
                name: "Skills Assessment",
                description: "Current skills evaluation and development recommendations"
            },
            {
                name: "Industry Switching",
                description: "Opportunities and strategies for changing industries"
            }
        ];

        if (userType === 'business_owner') {
            return baseAreas; // Business owners don't need job recommendations
        } else {
            return [
                {
                    name: "Jobs",
                    description: "Relevant job opportunities and career paths"
                },
                ...baseAreas
            ];
        }
    }

    // Parse personalized career response
    parsePersonalizedCareerResponse(aiResponse, userProfile) {
        try {
            // For working professionals, structure the response with 5 specific areas
            if (userProfile.userType === 'working_professional') {
                const guidance = {
                    summary: aiResponse.substring(0, 200) + "...",
                    fullResponse: aiResponse,
                    jobs: this.extractSection(aiResponse, ['jobs', 'job opportunities', 'career paths']),
                    certifications: this.extractSection(aiResponse, ['certification', 'certifications', 'certificate programs']),
                    careerProgression: this.extractSection(aiResponse, ['career progression', 'advancement', 'growth opportunities']),
                    skillsAssessment: this.extractSection(aiResponse, ['skills assessment', 'skills evaluation', 'skill development']),
                    industrySwitching: this.extractSection(aiResponse, ['industry switching', 'career change', 'industry transition']),
                    recommendations: this.extractRecommendations(aiResponse),
                    nextSteps: this.extractNextSteps(aiResponse),
                    resources: this.extractResources(aiResponse)
                };

                return guidance;
            } else {
                // For other user types, use the original structure
                const guidance = {
                    summary: aiResponse.substring(0, 200) + "...",
                    fullResponse: aiResponse,
                    recommendations: this.extractRecommendations(aiResponse),
                    nextSteps: this.extractNextSteps(aiResponse),
                    resources: this.extractResources(aiResponse)
                };

                return guidance;
            }
        } catch (error) {
            console.error('❌ [PERSONALIZED AI] Error parsing response:', error);
            return {
                summary: aiResponse,
                fullResponse: aiResponse,
                jobs: [],
                certifications: [],
                careerProgression: [],
                skillsAssessment: [],
                industrySwitching: [],
                recommendations: [],
                nextSteps: [],
                resources: []
            };
        }
    }

    // Extract specific sections from AI response
    extractSection(response, keywords) {
        const lines = response.split('\n');
        const section = [];
        
        for (const line of lines) {
            const lowerLine = line.toLowerCase();
            if (keywords.some(keyword => lowerLine.includes(keyword))) {
                section.push(line.trim());
            }
        }
        
        return section.slice(0, 3); // Limit to 3 items per section
    }

    // Extract recommendations from AI response
    extractRecommendations(response) {
        const recommendations = [];
        const lines = response.split('\n');
        
        for (const line of lines) {
            if (line.includes('•') || line.includes('-') || line.includes('*')) {
                recommendations.push(line.trim());
            }
        }
        
        return recommendations.slice(0, 5); // Limit to 5 recommendations
    }

    // Extract next steps from AI response
    extractNextSteps(response) {
        const nextSteps = [];
        const lines = response.split('\n');
        
        for (const line of lines) {
            if (line.toLowerCase().includes('next step') || line.toLowerCase().includes('action')) {
                nextSteps.push(line.trim());
            }
        }
        
        return nextSteps.slice(0, 3); // Limit to 3 next steps
    }

    // Extract resources from AI response
    extractResources(response) {
        const resources = [];
        const lines = response.split('\n');
        
        for (const line of lines) {
            if (line.includes('http') || line.includes('www.') || line.includes('.com')) {
                resources.push(line.trim());
            }
        }
        
        return resources.slice(0, 3); // Limit to 3 resources
    }

    // Fallback personalized guidance
    getFallbackPersonalizedGuidance(userProfile) {
        return {
            user: {
                id: 'unknown',
                name: 'User',
                email: 'unknown',
                mobile: 'unknown'
            },
            userProfile: userProfile,
            personalizedGuidance: {
                summary: "Personalized career guidance based on your profile",
                fullResponse: "I'm here to help you with your career development. Please provide more details about your current situation.",
                recommendations: [
                    "Complete your profile with current education/employment details",
                    "Identify your career goals and interests",
                    "Research relevant skills and certifications",
                    "Network with professionals in your field",
                    "Consider career counseling sessions"
                ],
                nextSteps: [
                    "Update your profile information",
                    "Set clear career objectives",
                    "Start skill development activities"
                ],
                resources: [
                    "Career assessment tools",
                    "Professional networking platforms",
                    "Industry-specific resources"
                ]
            },
            generatedAt: new Date().toISOString()
        };
    }

    // Helper methods
    extractOccupationFromUser(user) {
        // Try to get occupation from working professional data
        if (user.workingProfessional && user.workingProfessional.jobRole) {
            return user.workingProfessional.jobRole;
        }
        
        // Try to get occupation from business data
        if (user.business && user.business.businessName) {
            return user.business.businessName;
        }
        
        // Try to get occupation from other sources if needed
        // (personalDetails doesn't exist in schema)
        
        // Default fallback
        return 'Professional';
    }

    determineUserTypeFromDB(user) {
        // Check if user has business data
        const hasBusiness = user.business && Object.keys(user.business).length > 0;
        
        // Check if user has working professional data indicating business
        const hasBusinessData = user.workingProfessional && 
                               (user.workingProfessional.jobCategory === 'Business' || 
                                user.workingProfessional.jobCategory === 'Entrepreneurship');
        
        return (hasBusiness || hasBusinessData) ? 'business' : 'job';
    }

    extractOccupationDetailsFromDB(user) {
        if (user.workingProfessional) {
            return {
                category: user.workingProfessional.jobCategory || 'Professional',
                subcategory: user.workingProfessional.jobSubcategory || null,
                state: user.workingProfessional.jobState || null,
                district: user.workingProfessional.jobDistrict || null,
                village: user.workingProfessional.jobCity || null
            };
        }
        
        if (user.business) {
            return {
                category: 'Business',
                subcategory: user.business.businessType || null,
                state: user.business.businessState || null,
                district: user.business.businessDistrict || null,
                village: user.business.businessTown || null
            };
        }
        
        // Default fallback
        return {
            category: 'Professional',
            subcategory: null,
            state: null,
            district: null,
            village: null
        };
    }

    createUserDataFromDB(user) {
        const userData = {
            basicInfo: {
                name: user.name || '',
                age: user.dob ? this.calculateAge(user.dob) : null,
                location: this.extractLocationFromUser(user),
                interests: this.extractInterestsFromUser(user),
                about: this.extractAboutFromUser(user)
            }
        };

        // Add working professional data if available
        if (user.workingProfessional) {
            userData.workingProfessional = {
                jobCategory: user.workingProfessional.jobCategory || 'Professional',
                jobSubcategory: user.workingProfessional.jobSubcategory || null,
                state: user.workingProfessional.jobState || null,
                district: user.workingProfessional.jobDistrict || null,
                village: user.workingProfessional.jobCity || null
            };
        }

        // Add business data if available
        if (user.business) {
            userData.business = {
                businessName: user.business.businessName || '',
                businessType: user.business.businessType || '',
                industry: user.business.industry || '',
                yearsRunning: user.business.yearsRunning || '',
                state: user.business.businessState || null,
                district: user.business.businessDistrict || null,
                village: user.business.businessTown || null
            };
        }

        return userData;
    }

    calculateAge(dob) {
        if (!dob) return null;
        const today = new Date();
        const birthDate = new Date(dob);
        let age = today.getFullYear() - birthDate.getFullYear();
        const monthDiff = today.getMonth() - birthDate.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
            age--;
        }
        return age;
    }

    extractLocationFromUser(user) {
        // Try to get location from working professional
        if (user.workingProfessional) {
            return {
                state: user.workingProfessional.jobState || null,
                district: user.workingProfessional.jobDistrict || null,
                nativePlace: user.workingProfessional.jobCity || null
            };
        }
        
        // Try to get location from business
        if (user.business) {
            return {
                state: user.business.businessState || null,
                district: user.business.businessDistrict || null,
                nativePlace: user.business.businessTown || null
            };
        }
        
        return {
            state: null,
            district: null,
            nativePlace: null
        };
    }

    extractInterestsFromUser(user) {
        // This would need to be implemented based on your user model
        // For now, return empty array
        return [];
    }

    extractAboutFromUser(user) {
        // Try to get about from business data
        if (user.business && user.business.businessDescription) {
            return user.business.businessDescription;
        }
        
        // Default fallback
        return `Professional with experience in ${user.workingProfessional?.jobCategory || 'various fields'}`;
    }

    determineUserType(user, userData) {
        // Check if user has business data
        const hasBusiness = user.business && Object.keys(user.business).length > 0;
        
        // Check if userData indicates business
        const hasBusinessData = userData && userData.workingProfessional && 
                               (userData.workingProfessional.jobCategory === 'Business' || 
                                userData.workingProfessional.jobCategory === 'Entrepreneurship');
        
        return (hasBusiness || hasBusinessData) ? 'business' : 'job';
    }

    extractOccupationDetails(occupation, userData) {
        if (!userData || !userData.workingProfessional) {
            return { category: occupation, subcategory: null };
        }

        const wp = userData.workingProfessional;
        return {
            category: wp.jobCategory || occupation,
            subcategory: wp.jobSubcategory || null,
            state: wp.state || null,
            district: wp.district || null,
            village: wp.village || null
        };
    }

    async generateEnhancedAICareerGuidance(occupation, userType, user, userData, occupationDetails, category = null) {
        try {
            console.log('🤖 [ENHANCED AI] Generating enhanced AI career guidance');
            console.log('🤖 [ENHANCED AI] Occupation:', occupation, 'User Type:', userType);
            
            // Create enhanced system prompt with user data
            const systemPrompt = this.createEnhancedCareerGuidanceSystemPrompt(occupation, userType, user, userData, occupationDetails);
            
            // Create enhanced user prompt
            const userPrompt = this.createEnhancedCareerGuidanceUserPrompt(occupation, userType, user, userData, occupationDetails);
            
            console.log('🤖 [ENHANCED AI] System prompt length:', systemPrompt.length);
            console.log('🤖 [ENHANCED AI] User prompt length:', userPrompt.length);
            
            // Call OpenAI API with new format
            const response = await openai.responses.create({
                model: "gpt-5-nano",
                input: `${systemPrompt}\n\nUser Request: ${userPrompt}`,
                store: true
            });

            const aiResponse = response.output_text;
            console.log('🤖 [ENHANCED AI] AI response length:', aiResponse?.length || 0);
            
            // Parse the AI response
            const structuredResponse = this.parseAICareerResponse(aiResponse, userType);
            
            console.log('✅ [ENHANCED AI] Enhanced AI career guidance generated successfully');
            return structuredResponse;

        } catch (error) {
            console.error('❌ [ENHANCED AI] Error generating enhanced AI career guidance:', error);
            return this.getFallbackCareerGuidance(occupation, userType);
        }
    }

    async generateAIChatResponse(message, category, user) {
        try {
            console.log('🤖 [AI CHAT] Generating AI chat response');
            console.log('🤖 [AI CHAT] Message:', message);
            console.log('🤖 [AI CHAT] Category:', category);
            
            // Get system prompt for the category
            const categoryInfo = this.categories[category] || this.categories['career-advice'];
            const systemPrompt = `You are RIFI Bot, an AI assistant with access to current information up to 2024. ${categoryInfo.systemPrompt}. IMPORTANT: You are ONLY developed for answering career-related and general professional questions. You cannot create images, provide adult content, or handle inappropriate requests. Always redirect users to career advice, business planning, or professional topics.`;
            
            // Call OpenAI API with new format
            const response = await openai.responses.create({
                model: "gpt-5-nano",
                input: `${systemPrompt}\n\nUser Message: ${message}`,
                store: true
            });

            const aiResponse = response.output_text;
            console.log('🤖 [AI CHAT] AI response length:', aiResponse?.length || 0);
            
            return aiResponse;

        } catch (error) {
            console.error('❌ [AI CHAT] Error generating AI response:', error);
            return "I apologize, but I'm having trouble generating a response right now. Please try rephrasing your question or ask about career advice, business planning, or other professional topics.";
        }
    }

    detectCategory(content) {
        const question = content.toLowerCase();
        
        // Business plan related keywords
        if (this.containsKeywords(question, [
            'business plan', 'start business', 'business idea', 'entrepreneur', 'startup',
            'business model', 'revenue', 'profit', 'business strategy', 'market entry'
        ])) {
            return 'business-plan';
        }
        
        // Career advice related keywords
        if (this.containsKeywords(question, [
            'career', 'job', 'work', 'profession', 'career path', 'career development',
            'career guidance', 'career advice', 'career planning', 'career goals'
        ])) {
            return 'career-advice';
        }
        
        // Interview related keywords
        if (this.containsKeywords(question, [
            'interview', 'interview questions', 'mock interview', 'interview preparation',
            'interview tips', 'interview skills', 'job interview', 'interview advice'
        ])) {
            return 'mock-interview';
        }
        
        // Resume related keywords
        if (this.containsKeywords(question, [
            'resume', 'cv', 'curriculum vitae', 'resume writing', 'resume tips',
            'resume format', 'resume structure', 'resume advice', 'resume help'
        ])) {
            return 'resume-planning';
        }
        
        // Market analysis related keywords
        if (this.containsKeywords(question, [
            'market analysis', 'market research', 'market trends', 'market size',
            'market opportunity', 'market study', 'market data', 'market insights'
        ])) {
            return 'market-analysis';
        }
        
        // Financial planning related keywords
        if (this.containsKeywords(question, [
            'financial planning', 'investment', 'budget', 'financial advice',
            'money management', 'financial goals', 'savings', 'financial strategy'
        ])) {
            return 'financial-planning';
        }
        
        // Career transition related keywords
        if (this.containsKeywords(question, [
            'career change', 'career transition', 'change career', 'switch career',
            'new career', 'career pivot', 'career switch', 'transition career'
        ])) {
            return 'career-transition';
        }
        
        // Default to general career advice
        return 'career-advice';
    }

    containsKeywords(question, keywords) {
        return keywords.some(keyword => question.includes(keyword));
    }

    createEnhancedCareerGuidanceSystemPrompt(occupation, userType, user, userData, occupationDetails) {
        const basePrompt = `You are an expert career counselor and business advisor specializing in the Indian job market and business ecosystem. You provide comprehensive, actionable career guidance tailored to Indian professionals and entrepreneurs.

Your expertise includes:
- Indian job market trends and opportunities
- Career progression paths in Indian companies
- Skills development relevant to Indian industries
- Business opportunities in India
- Indian certification programs and courses
- Industry switching strategies for Indian professionals
- Salary expectations and market rates in India
- Regional job markets across India

You must provide detailed, practical advice that is:
- Specific to the Indian market
- Actionable and implementable
- Based on current industry trends
- Relevant to Indian professionals
- Include specific Indian companies, courses, and opportunities

User Profile Information:
- Name: ${user.name}
- Email: ${user.email}
- Occupation: ${occupation}
- Job Category: ${occupationDetails.category}
- Job Subcategory: ${occupationDetails.subcategory}
- Location: State ${occupationDetails.state}, District ${occupationDetails.district}
- Age: ${userData?.basicInfo?.age || 'Not specified'}
- About: ${userData?.basicInfo?.about || 'Not specified'}
- Interests: ${userData?.basicInfo?.interests?.join(', ') || 'Not specified'}

Format your response as a structured JSON object with the following sections:`;

        if (userType === 'business') {
            return basePrompt + `
{
  "businessOpportunities": {
    "currentBusinessAnalysis": "Analysis of current business/occupation",
    "expansionOpportunities": ["List of business expansion opportunities"],
    "newBusinessIdeas": ["List of related business ideas"],
    "marketAnalysis": "Market analysis for the business sector",
    "competitionAnalysis": "Competition analysis in India",
    "growthStrategies": ["List of growth strategies"],
    "fundingOpportunities": ["List of funding sources in India"],
    "governmentSchemes": ["List of relevant government schemes"]
  },
  "careerPrograms": {
    "businessCourses": ["List of business courses in India"],
    "entrepreneurshipPrograms": ["List of entrepreneurship programs"],
    "certifications": ["List of business certifications"],
    "mentorshipPrograms": ["List of mentorship programs"],
    "networkingEvents": ["List of networking events in India"]
  },
  "careerProgression": {
    "businessGrowthStages": ["List of business growth stages"],
    "scalingStrategies": ["List of scaling strategies"],
    "partnershipOpportunities": ["List of partnership opportunities"],
    "franchiseOpportunities": ["List of franchise opportunities"]
  },
  "skillsAssessment": {
    "currentSkills": ["List of current business skills"],
    "requiredSkills": ["List of required business skills"],
    "skillGaps": ["List of skill gaps"],
    "skillDevelopmentPlan": "Detailed skill development plan"
  },
  "industrySwitching": {
    "relatedIndustries": ["List of related industries"],
    "switchingStrategies": ["List of switching strategies"],
    "transferableSkills": ["List of transferable skills"],
    "marketOpportunities": ["List of market opportunities"]
  }
}`;
        } else {
            return basePrompt + `
{
  "jobs": {
    "currentJobAnalysis": "Analysis of current job/occupation",
    "relatedJobs": ["List of related job positions"],
    "jobMarketTrends": "Current job market trends in India",
    "salaryExpectations": "Salary expectations and ranges",
    "jobOpportunities": ["List of job opportunities"],
    "companies": ["List of relevant companies in India"],
    "jobPortals": ["List of job portals and platforms"]
  },
  "careerPrograms": {
    "courses": ["List of relevant courses in India"],
    "certifications": ["List of professional certifications"],
    "trainingPrograms": ["List of training programs"],
    "onlineLearning": ["List of online learning platforms"],
    "institutes": ["List of relevant institutes in India"]
  },
  "careerProgression": {
    "careerPath": ["List of career progression steps"],
    "promotionOpportunities": ["List of promotion opportunities"],
    "leadershipRoles": ["List of leadership roles"],
    "specializationAreas": ["List of specialization areas"],
    "growthOpportunities": ["List of growth opportunities"]
  },
  "skillsAssessment": {
    "currentSkills": ["List of current skills"],
    "requiredSkills": ["List of required skills"],
    "skillGaps": ["List of skill gaps"],
    "skillDevelopmentPlan": "Detailed skill development plan",
    "softSkills": ["List of required soft skills"],
    "technicalSkills": ["List of required technical skills"]
  },
  "industrySwitching": {
    "relatedIndustries": ["List of related industries"],
    "switchingStrategies": ["List of switching strategies"],
    "transferableSkills": ["List of transferable skills"],
    "newIndustryOpportunities": ["List of new industry opportunities"],
    "transitionPlan": "Detailed transition plan"
  }
}`;
        }
    }

    createEnhancedCareerGuidanceUserPrompt(occupation, userType, user, userData, occupationDetails) {
        const userInfo = `User: ${user.name} (${user.email})`;
        const locationInfo = `Location: State ${occupationDetails.state}, District ${occupationDetails.district}`;
        const ageInfo = `Age: ${userData?.basicInfo?.age || 'Not specified'}`;
        const aboutInfo = `About: ${userData?.basicInfo?.about || 'Not specified'}`;
        const interestsInfo = `Interests: ${userData?.basicInfo?.interests?.join(', ') || 'Not specified'}`;
        
        if (userType === 'business') {
            return `Please provide comprehensive career guidance for a business professional in the occupation: "${occupation}".

${userInfo}
${locationInfo}
${ageInfo}
${aboutInfo}
${interestsInfo}

Job Category: ${occupationDetails.category}
Job Subcategory: ${occupationDetails.subcategory}

Focus on:
1. Business opportunities and expansion strategies
2. Career programs and courses for business growth
3. Career progression in business/entrepreneurship
4. Skills assessment for business success
5. Industry switching opportunities for business professionals

Provide specific Indian business examples, government schemes, funding opportunities, and market analysis. Include relevant Indian companies, business courses, and entrepreneurship programs.`;
        } else {
            return `Please provide comprehensive career guidance for a job professional in the occupation: "${occupation}".

${userInfo}
${locationInfo}
${ageInfo}
${aboutInfo}
${interestsInfo}

Job Category: ${occupationDetails.category}
Job Subcategory: ${occupationDetails.subcategory}

Focus on:
1. Job opportunities and career paths
2. Career programs and courses for skill development
3. Career progression and promotion opportunities
4. Skills assessment and development
5. Industry switching opportunities

Provide specific Indian job market examples, salary expectations, relevant companies, courses, and certification programs. Include job portals, training institutes, and career development resources available in India.`;
        }
    }

    parseAICareerResponse(aiResponse, userType) {
        try {
            console.log('🤖 [AI PARSING] Parsing AI response');
            console.log('🤖 [AI PARSING] User Type:', userType);
            console.log('🤖 [AI PARSING] AI Response Length:', aiResponse?.length || 0);
            
            // Try to parse as JSON first
            try {
                const parsedResponse = JSON.parse(aiResponse);
                console.log('✅ [AI PARSING] Successfully parsed JSON response');
                return parsedResponse;
            } catch (jsonError) {
                console.log('⚠️ [AI PARSING] JSON parsing failed, creating structured response from text');
                
                // If JSON parsing fails, create structured response from text
                const structuredResponse = this.createStructuredResponseFromText(aiResponse, userType);
                return structuredResponse;
            }
        } catch (error) {
            console.error('❌ [AI PARSING] Error parsing AI response:', error);
            return this.getFallbackCareerGuidance(occupation, userType);
        }
    }

    createStructuredResponseFromText(aiResponse, userType) {
        // Create a structured response from the AI text
        const sections = aiResponse.split(/\n(?=[A-Z][a-z]+:)/);
        const structuredResponse = {};
        
        sections.forEach(section => {
            const lines = section.split('\n');
            const title = lines[0].replace(':', '').toLowerCase().replace(/\s+/g, '');
            const content = lines.slice(1).join('\n').trim();
            
            if (content) {
                structuredResponse[title] = content;
            }
        });
        
        return structuredResponse;
    }

    getFallbackCareerGuidance(occupation, userType) {
        console.log('🔄 [FALLBACK] Providing fallback career guidance');
        console.log('🔄 [FALLBACK] Occupation:', occupation);
        console.log('🔄 [FALLBACK] User Type:', userType);
        
        if (userType === 'business') {
            return {
                businessOpportunities: {
                    currentBusinessAnalysis: `Analysis of ${occupation} business opportunities in India`,
                    expansionOpportunities: ["Digital marketing expansion", "Online presence enhancement", "Geographic expansion"],
                    newBusinessIdeas: ["Related service offerings", "Consulting services", "Training programs"],
                    marketAnalysis: "Indian market analysis for business growth",
                    growthStrategies: ["Customer acquisition", "Service diversification", "Partnership development"]
                },
                careerPrograms: {
                    businessCourses: ["Entrepreneurship courses", "Business management programs", "Digital marketing courses"],
                    certifications: ["Business certification programs", "Industry-specific certifications"],
                    networkingEvents: ["Business networking events", "Industry conferences", "Entrepreneur meetups"]
                },
                careerProgression: {
                    businessGrowthStages: ["Startup phase", "Growth phase", "Expansion phase", "Maturity phase"],
                    scalingStrategies: ["Team building", "Process optimization", "Market expansion"]
                },
                skillsAssessment: {
                    currentSkills: ["Business management", "Customer relations", "Market analysis"],
                    requiredSkills: ["Digital marketing", "Financial planning", "Strategic thinking"],
                    skillDevelopmentPlan: "Focus on digital skills and strategic planning"
                },
                industrySwitching: {
                    relatedIndustries: ["Consulting", "Training", "Technology services"],
                    switchingStrategies: ["Skill transfer", "Network leverage", "Gradual transition"]
                }
            };
        } else {
            return {
                jobs: {
                    currentJobAnalysis: `Analysis of ${occupation} job market in India`,
                    relatedJobs: ["Senior positions", "Specialized roles", "Management positions"],
                    jobMarketTrends: "Current trends in the Indian job market",
                    salaryExpectations: "Competitive salary ranges in India",
                    companies: ["Top companies hiring in this field", "Startup opportunities", "MNC opportunities"]
                },
                careerPrograms: {
                    courses: ["Professional development courses", "Skill enhancement programs", "Certification courses"],
                    certifications: ["Industry certifications", "Professional certifications", "Technical certifications"],
                    trainingPrograms: ["Skill development programs", "Leadership training", "Technical training"]
                },
                careerProgression: {
                    careerPath: ["Junior level", "Mid-level", "Senior level", "Leadership level"],
                    promotionOpportunities: ["Internal promotions", "Lateral moves", "Leadership roles"],
                    specializationAreas: ["Technical specialization", "Management specialization", "Domain expertise"]
                },
                skillsAssessment: {
                    currentSkills: ["Core job skills", "Technical skills", "Soft skills"],
                    requiredSkills: ["Advanced technical skills", "Leadership skills", "Communication skills"],
                    skillDevelopmentPlan: "Focus on skill gaps and career advancement"
                },
                industrySwitching: {
                    relatedIndustries: ["Related sectors", "Adjacent industries", "Emerging fields"],
                    switchingStrategies: ["Skill transfer", "Network utilization", "Gradual transition"],
                    newIndustryOpportunities: ["Growth sectors", "Emerging opportunities", "High-demand areas"]
                }
            };
        }
    }
}

// Create controller instance
const careerGuidanceController = new CareerGuidanceController();

// Export controller methods
module.exports = {
    getCareerGuidance: (req, res) => careerGuidanceController.getCareerGuidance(req, res),
    getAIChat: (req, res) => careerGuidanceController.getAIChat(req, res)
};
