/**
 * Test Engine
 * Handles loading content, managing exercises, and tracking progress
 */
/* global AuthManager */
class TestEngine {
    static contentCache = {};
    static currentExercise = null;
    static currentSession = null;

    /**
     * Load content for a specific level and skill
     */
    static async loadContent(level, skill) {
        const cacheKey = `${level}_${skill}`;
        
        if (this.contentCache[cacheKey]) {
            return this.contentCache[cacheKey];
        }

        try {
            // Map levels to content directories
            const levelMap = {
                'A1': 'beginner',
                'A2': 'beginner', 
                'B1': 'intermediate',
                'B2': 'intermediate',
                'C1-C2': 'advanced'
            };

            const directory = levelMap[level];
            const filename = `${level.toLowerCase()}_${skill}.json`;
            const contentPath = `../../content/${directory}/${filename}`;

            const response = await fetch(contentPath);
            if (!response.ok) {
                throw new Error(`Failed to load content: ${response.status}`);
            }

            const content = await response.json();
            this.contentCache[cacheKey] = content;
            return content;
        } catch (error) {
            console.error(`Error loading content for ${level} ${skill}:`, error);
            
            // Return mock content structure if file not found
            return {
                level: level,
                name: `${level} ${skill.charAt(0).toUpperCase() + skill.slice(1)}`,
                description: `${level} level ${skill} exercises`,
                exercises: []
            };
        }
    }

    /**
     * Get content counts for all levels and skills
     */
    static async getContentCounts() {
        const levels = ['A1', 'A2', 'B1', 'B2', 'C1-C2'];
        const skills = ['vocabulary', 'grammar', 'reading', 'writing'];
        const counts = {};

        for (const level of levels) {
            counts[level] = {};
            for (const skill of skills) {
                try {
                    const content = await this.loadContent(level, skill);
                    counts[level][skill] = content.exercises ? content.exercises.length : 0;
                } catch {
                    counts[level][skill] = 0;
                }
            }
        }

        return counts;
    }

    /**
     * Start a new exercise session
     */
    static startSession(level, skill, exerciseCount = 10) {
        this.currentSession = {
            level,
            skill,
            exerciseCount,
            currentIndex: 0,
            exercises: [],
            answers: [],
            score: 0,
            startTime: Date.now(),
            timeSpent: 0
        };

        return this.currentSession;
    }

    /**
     * Load exercises for current session
     */
    static async loadSessionExercises() {
        if (!this.currentSession) {
            throw new Error('No active session');
        }

        const content = await this.loadContent(this.currentSession.level, this.currentSession.skill);
        
        if (!content.exercises || content.exercises.length === 0) {
            throw new Error('No exercises available for this level and skill');
        }

        // Shuffle and select exercises
        const shuffled = [...content.exercises].sort(() => Math.random() - 0.5);
        this.currentSession.exercises = shuffled.slice(0, this.currentSession.exerciseCount);
        
        return this.currentSession.exercises;
    }

    /**
     * Get current exercise
     */
    static getCurrentExercise() {
        if (!this.currentSession || !this.currentSession.exercises) {
            return null;
        }

        const index = this.currentSession.currentIndex;
        if (index >= this.currentSession.exercises.length) {
            return null;
        }

        return {
            exercise: this.currentSession.exercises[index],
            index: index + 1,
            total: this.currentSession.exercises.length
        };
    }

    /**
     * Submit answer for current exercise
     */
    static submitAnswer(answer) {
        if (!this.currentSession) {
            throw new Error('No active session');
        }

        const currentExercise = this.getCurrentExercise();
        if (!currentExercise) {
            throw new Error('No current exercise');
        }

        const exercise = currentExercise.exercise;
        const isCorrect = this.checkAnswer(exercise, answer);
        
        // Record answer
        this.currentSession.answers.push({
            exerciseId: exercise.id,
            userAnswer: answer,
            correctAnswer: this.getCorrectAnswer(exercise),
            isCorrect,
            timeSpent: Date.now() - this.currentSession.startTime - this.currentSession.timeSpent
        });

        if (isCorrect) {
            this.currentSession.score++;
        }

        // Update time spent
        this.currentSession.timeSpent = Date.now() - this.currentSession.startTime;

        return {
            isCorrect,
            correctAnswer: this.getCorrectAnswer(exercise),
            explanation: exercise.explanation || 'No explanation available'
        };
    }

    /**
     * Move to next exercise
     */
    static nextExercise() {
        if (!this.currentSession) {
            return false;
        }

        this.currentSession.currentIndex++;
        return this.currentSession.currentIndex < this.currentSession.exercises.length;
    }

    /**
     * Check if session is complete
     */
    static isSessionComplete() {
        if (!this.currentSession) {
            return true;
        }

        return this.currentSession.currentIndex >= this.currentSession.exercises.length;
    }

    /**
     * Get session results
     */
    static getSessionResults() {
        if (!this.currentSession) {
            return null;
        }

        const totalQuestions = this.currentSession.exercises.length;
        const correctAnswers = this.currentSession.score;
        const percentage = Math.round((correctAnswers / totalQuestions) * 100);
        const timeSpentMinutes = Math.round(this.currentSession.timeSpent / 60000);

        return {
            level: this.currentSession.level,
            skill: this.currentSession.skill,
            totalQuestions,
            correctAnswers,
            incorrectAnswers: totalQuestions - correctAnswers,
            percentage,
            timeSpent: timeSpentMinutes,
            answers: this.currentSession.answers,
            grade: this.getGrade(percentage)
        };
    }

    /**
     * Save session results to user progress
     */
    static async saveResults() {
        const results = this.getSessionResults();
        if (!results) {
            return false;
        }

        const user = AuthManager.getCurrentUser();
        if (!user) {
            return false;
        }

        // Update user progress
        const currentProgress = user.progress;
        
        // Update skill-specific progress
        const skillProgress = currentProgress.levelProgress[results.level][results.skill];
        const newProgress = Math.max(skillProgress, results.percentage);
        currentProgress.levelProgress[results.level][results.skill] = newProgress;

        // Update overall stats
        currentProgress.exercisesCompleted += results.totalQuestions;
        currentProgress.totalScore += results.correctAnswers;
        currentProgress.timeSpent += results.timeSpent;

        // Check if level should be updated
        const levelAverage = this.calculateLevelAverage(results.level, currentProgress.levelProgress[results.level]);
        if (levelAverage >= 70 && this.shouldUpdateCurrentLevel(results.level, currentProgress.currentLevel)) {
            currentProgress.currentLevel = this.getNextLevel(results.level);
        }

        // Save updated progress
        const updateResult = AuthManager.updateProgress(currentProgress);
        
        if (updateResult.success) {
            // Add to recent activity
            this.addToRecentActivity(results);
        }

        return updateResult.success;
    }

    /**
     * Helper methods
     */
    static checkAnswer(exercise, answer) {
        switch (exercise.type) {
            case 'multiple_choice':
                return parseInt(answer) === exercise.correct_answer;
            case 'fill_blank':
                return answer.toLowerCase().trim() === exercise.correct_answer.toLowerCase().trim();
            case 'true_false':
                return answer === exercise.correct_answer;
            case 'matching':
                return JSON.stringify(answer) === JSON.stringify(exercise.correct_answer);
            default:
                return false;
        }
    }

    static getCorrectAnswer(exercise) {
        switch (exercise.type) {
            case 'multiple_choice':
                return exercise.options[exercise.correct_answer];
            case 'fill_blank':
            case 'true_false':
                return exercise.correct_answer;
            case 'matching':
                return exercise.correct_answer;
            default:
                return 'Unknown';
        }
    }

    static getGrade(percentage) {
        if (percentage >= 90) return 'A';
        if (percentage >= 80) return 'B';
        if (percentage >= 70) return 'C';
        if (percentage >= 60) return 'D';
        return 'F';
    }

    static calculateLevelAverage(level, levelProgress) {
        const skills = ['vocabulary', 'grammar', 'reading', 'writing'];
        const total = skills.reduce((sum, skill) => sum + levelProgress[skill], 0);
        return total / skills.length;
    }

    static shouldUpdateCurrentLevel(completedLevel, currentLevel) {
        const levelOrder = ['A1', 'A2', 'B1', 'B2', 'C1-C2'];
        const completedIndex = levelOrder.indexOf(completedLevel);
        const currentIndex = levelOrder.indexOf(currentLevel);
        return completedIndex >= currentIndex;
    }

    static getNextLevel(currentLevel) {
        const levelOrder = ['A1', 'A2', 'B1', 'B2', 'C1-C2'];
        const currentIndex = levelOrder.indexOf(currentLevel);
        return currentIndex < levelOrder.length - 1 ? levelOrder[currentIndex + 1] : currentLevel;
    }

    static addToRecentActivity(results) {
        const activity = {
            id: Date.now(),
            type: 'exercise_completed',
            level: results.level,
            skill: results.skill,
            score: results.percentage,
            timestamp: new Date().toISOString()
        };

        // Get existing activities
        let activities = JSON.parse(localStorage.getItem('recentActivities') || '[]');
        
        // Add new activity
        activities.unshift(activity);
        
        // Keep only last 20 activities
        activities = activities.slice(0, 20);
        
        // Save back to localStorage
        localStorage.setItem('recentActivities', JSON.stringify(activities));
    }

    /**
     * Get recent activities
     */
    static getRecentActivities(limit = 10) {
        const activities = JSON.parse(localStorage.getItem('recentActivities') || '[]');
        return activities.slice(0, limit);
    }

    /**
     * Generate assessment test
     */
    static async generateAssessment() {
        const levels = ['A1', 'A2', 'B1', 'B2'];
        const skills = ['vocabulary', 'grammar'];
        const assessmentExercises = [];

        for (const level of levels) {
            for (const skill of skills) {
                try {
                    const content = await this.loadContent(level, skill);
                    if (content.exercises && content.exercises.length > 0) {
                        // Take 2 random exercises from each level/skill combination
                        const shuffled = [...content.exercises].sort(() => Math.random() - 0.5);
                        const selected = shuffled.slice(0, 2).map(exercise => ({
                            ...exercise,
                            assessmentLevel: level,
                            assessmentSkill: skill
                        }));
                        assessmentExercises.push(...selected);
                    }
                } catch (error) {
                    console.warn(`Could not load ${level} ${skill} for assessment:`, error);
                }
            }
        }

        // Shuffle final assessment
        return assessmentExercises.sort(() => Math.random() - 0.5);
    }

    /**
     * Evaluate assessment results
     */
    static evaluateAssessment(answers) {
        const levelScores = {
            'A1': { correct: 0, total: 0 },
            'A2': { correct: 0, total: 0 },
            'B1': { correct: 0, total: 0 },
            'B2': { correct: 0, total: 0 }
        };

        answers.forEach(answer => {
            const level = answer.assessmentLevel;
            if (levelScores[level]) {
                levelScores[level].total++;
                if (answer.isCorrect) {
                    levelScores[level].correct++;
                }
            }
        });

        // Determine recommended level
        let recommendedLevel = 'A1';
        for (const level of ['B2', 'B1', 'A2', 'A1']) {
            const score = levelScores[level];
            if (score.total > 0) {
                const percentage = (score.correct / score.total) * 100;
                if (percentage >= 70) {
                    recommendedLevel = level;
                    break;
                }
            }
        }

        return {
            recommendedLevel,
            levelScores,
            totalCorrect: Object.values(levelScores).reduce((sum, score) => sum + score.correct, 0),
            totalQuestions: Object.values(levelScores).reduce((sum, score) => sum + score.total, 0)
        };
    }

    /**
     * Clear current session
     */
    static clearSession() {
        this.currentSession = null;
        this.currentExercise = null;
    }

    /**
     * Get available skills for a level
     */
    static getAvailableSkills(level) {
         
        return ['vocabulary', 'grammar', 'reading', 'writing'];
    }

    /**
     * Get level information
     */
    static getLevelInfo(level) {
        const levelInfo = {
            'A1': {
                name: 'Breakthrough',
                description: 'Beginner Level',
                color: 'green',
                icon: 'fas fa-seedling'
            },
            'A2': {
                name: 'Waystage', 
                description: 'Elementary Level',
                color: 'blue',
                icon: 'fas fa-walking'
            },
            'B1': {
                name: 'Threshold',
                description: 'Intermediate Level', 
                color: 'yellow',
                icon: 'fas fa-mountain'
            },
            'B2': {
                name: 'Vantage',
                description: 'Upper Intermediate Level',
                color: 'purple',
                icon: 'fas fa-rocket'
            },
            'C1-C2': {
                name: 'Mastery',
                description: 'Advanced Level',
                color: 'red',
                icon: 'fas fa-crown'
            }
        };

        return levelInfo[level] || levelInfo['A1'];
    }
}

// Export for use in other modules
/* global module */
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TestEngine;
}