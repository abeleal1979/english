/**
 * Authentication Manager
 * Handles user authentication, registration, and session management using localStorage
 */
class AuthManager {
    static STORAGE_KEYS = {
        USER: 'englishTestPrep_user',
        USERS: 'englishTestPrep_users',
        SESSION: 'englishTestPrep_session'
    };

    static DEMO_USERS = [
        {
            id: 'demo-1',
            email: 'demo@example.com',
            password: 'demo123',
            firstName: 'Demo',
            lastName: 'User',
            registrationDate: new Date().toISOString(),
            subscription: {
                type: 'standard',
                price: 29,
                days: 30,
                startDate: new Date().toISOString(),
                endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
                active: true
            },
            progress: {
                currentLevel: 'A1',
                completedLevels: [],
                totalScore: 0,
                exercisesCompleted: 0,
                timeSpent: 0
            }
        }
    ];

    /**
     * Initialize the authentication system
     */
    static init() {
        // Initialize demo users if not exists
        if (!localStorage.getItem(this.STORAGE_KEYS.USERS)) {
            localStorage.setItem(this.STORAGE_KEYS.USERS, JSON.stringify(this.DEMO_USERS));
        }
    }

    /**
     * Register a new user
     */
    static register(userData) {
        try {
            const users = this.getUsers();
            
            // Check if email already exists
            if (users.find(user => user.email === userData.email)) {
                return {
                    success: false,
                    message: 'An account with this email already exists'
                };
            }

            // Validate required fields
            if (!userData.email || !userData.password || !userData.firstName || !userData.lastName) {
                return {
                    success: false,
                    message: 'All fields are required'
                };
            }

            // Validate email format
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(userData.email)) {
                return {
                    success: false,
                    message: 'Please enter a valid email address'
                };
            }

            // Validate password strength
            if (userData.password.length < 6) {
                return {
                    success: false,
                    message: 'Password must be at least 6 characters long'
                };
            }

            // Create new user
            const newUser = {
                id: 'user-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
                email: userData.email.toLowerCase(),
                password: userData.password, // In real app, this would be hashed
                firstName: userData.firstName,
                lastName: userData.lastName,
                registrationDate: new Date().toISOString(),
                subscription: userData.subscription || null,
                progress: {
                    currentLevel: 'A1',
                    completedLevels: [],
                    totalScore: 0,
                    exercisesCompleted: 0,
                    timeSpent: 0,
                    levelProgress: {
                        A1: { vocabulary: 0, grammar: 0, reading: 0, writing: 0 },
                        A2: { vocabulary: 0, grammar: 0, reading: 0, writing: 0 },
                        B1: { vocabulary: 0, grammar: 0, reading: 0, writing: 0 },
                        B2: { vocabulary: 0, grammar: 0, reading: 0, writing: 0 },
                        'C1-C2': { vocabulary: 0, grammar: 0, reading: 0, writing: 0 }
                    }
                }
            };

            users.push(newUser);
            localStorage.setItem(this.STORAGE_KEYS.USERS, JSON.stringify(users));

            return {
                success: true,
                message: 'Account created successfully',
                user: this.sanitizeUser(newUser)
            };
        } catch (error) {
            console.error('Registration error:', error);
            return {
                success: false,
                message: 'An error occurred during registration'
            };
        }
    }

    /**
     * Login user
     */
    static login(email, password, remember = false) {
        try {
            const users = this.getUsers();
            const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());

            if (!user || user.password !== password) {
                return {
                    success: false,
                    message: 'Invalid email or password'
                };
            }

            // Create session
            const session = {
                userId: user.id,
                loginTime: new Date().toISOString(),
                remember: remember
            };

            // Store session and current user
            localStorage.setItem(this.STORAGE_KEYS.SESSION, JSON.stringify(session));
            localStorage.setItem(this.STORAGE_KEYS.USER, JSON.stringify(this.sanitizeUser(user)));

            return {
                success: true,
                message: 'Login successful',
                user: this.sanitizeUser(user)
            };
        } catch (error) {
            console.error('Login error:', error);
            return {
                success: false,
                message: 'An error occurred during login'
            };
        }
    }

    /**
     * Logout user
     */
    static logout() {
        localStorage.removeItem(this.STORAGE_KEYS.SESSION);
        localStorage.removeItem(this.STORAGE_KEYS.USER);
    }

    /**
     * Check if user is logged in
     */
    static isLoggedIn() {
        const session = localStorage.getItem(this.STORAGE_KEYS.SESSION);
        const user = localStorage.getItem(this.STORAGE_KEYS.USER);
        return !!(session && user);
    }

    /**
     * Get current user
     */
    static getCurrentUser() {
        const userStr = localStorage.getItem(this.STORAGE_KEYS.USER);
        return userStr ? JSON.parse(userStr) : null;
    }

    /**
     * Update user data
     */
    static updateUser(userData) {
        try {
            const users = this.getUsers();
            const userIndex = users.findIndex(u => u.id === userData.id);
            
            if (userIndex === -1) {
                return {
                    success: false,
                    message: 'User not found'
                };
            }

            // Update user in users array
            users[userIndex] = { ...users[userIndex], ...userData };
            localStorage.setItem(this.STORAGE_KEYS.USERS, JSON.stringify(users));

            // Update current user session
            const sanitizedUser = this.sanitizeUser(users[userIndex]);
            localStorage.setItem(this.STORAGE_KEYS.USER, JSON.stringify(sanitizedUser));

            return {
                success: true,
                message: 'User updated successfully',
                user: sanitizedUser
            };
        } catch (error) {
            console.error('Update user error:', error);
            return {
                success: false,
                message: 'An error occurred while updating user'
            };
        }
    }

    /**
     * Update user progress
     */
    static updateProgress(progressData) {
        const currentUser = this.getCurrentUser();
        if (!currentUser) {
            return { success: false, message: 'User not logged in' };
        }

        const users = this.getUsers();
        const userIndex = users.findIndex(u => u.id === currentUser.id);
        
        if (userIndex === -1) {
            return { success: false, message: 'User not found' };
        }

        // Update progress
        users[userIndex].progress = { ...users[userIndex].progress, ...progressData };
        
        return this.updateUser(users[userIndex]);
    }

    /**
     * Check subscription status
     */
    static hasActiveSubscription() {
        const user = this.getCurrentUser();
        if (!user || !user.subscription) {
            return false;
        }

        const now = new Date();
        const endDate = new Date(user.subscription.endDate);
        
        return user.subscription.active && now <= endDate;
    }

    /**
     * Get subscription info
     */
    static getSubscriptionInfo() {
        const user = this.getCurrentUser();
        if (!user || !user.subscription) {
            return null;
        }

        const now = new Date();
        const endDate = new Date(user.subscription.endDate);
        const daysRemaining = Math.max(0, Math.ceil((endDate - now) / (1000 * 60 * 60 * 24)));

        return {
            ...user.subscription,
            daysRemaining,
            isExpired: now > endDate
        };
    }

    /**
     * Process subscription payment (mock)
     */
    static processSubscription(planData, paymentData) {
        try {
            const currentUser = this.getCurrentUser();
            if (!currentUser) {
                return {
                    success: false,
                    message: 'User not logged in'
                };
            }

            // Simulate payment processing delay
            return new Promise((resolve) => {
                setTimeout(() => {
                    // Mock payment validation
                    if (!paymentData.cardNumber || !paymentData.expiryDate || !paymentData.cvv) {
                        resolve({
                            success: false,
                            message: 'Invalid payment information'
                        });
                        return;
                    }

                    // Create subscription
                    const subscription = {
                        type: planData.type,
                        price: planData.price,
                        days: planData.days,
                        startDate: new Date().toISOString(),
                        endDate: new Date(Date.now() + planData.days * 24 * 60 * 60 * 1000).toISOString(),
                        active: true,
                        paymentMethod: {
                            last4: paymentData.cardNumber.slice(-4),
                            type: this.getCardType(paymentData.cardNumber)
                        }
                    };

                    // Update user with subscription
                    const updateResult = this.updateUser({
                        ...currentUser,
                        subscription
                    });

                    if (updateResult.success) {
                        resolve({
                            success: true,
                            message: 'Subscription activated successfully',
                            subscription
                        });
                    } else {
                        resolve({
                            success: false,
                            message: 'Failed to activate subscription'
                        });
                    }
                }, 2000);
            });
        } catch (error) {
            console.error('Subscription processing error:', error);
            return Promise.resolve({
                success: false,
                message: 'An error occurred while processing subscription'
            });
        }
    }

    /**
     * Reset password (mock)
     */
    static resetPassword(email) {
        try {
            const users = this.getUsers();
            const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());

            if (!user) {
                return {
                    success: false,
                    message: 'No account found with this email address'
                };
            }

            // In a real app, this would send an email
            // For demo purposes, we'll just return success
            return {
                success: true,
                message: 'Password reset instructions have been sent to your email'
            };
        } catch (error) {
            console.error('Password reset error:', error);
            return {
                success: false,
                message: 'An error occurred while processing password reset'
            };
        }
    }

    /**
     * Helper methods
     */
    static getUsers() {
        const usersStr = localStorage.getItem(this.STORAGE_KEYS.USERS);
        return usersStr ? JSON.parse(usersStr) : [];
    }

    static sanitizeUser(user) {
        // eslint-disable-next-line no-unused-vars
        const { password, ...sanitizedUser } = user;
        return sanitizedUser;
    }

    static getCardType(cardNumber) {
        const number = cardNumber.replace(/\s/g, '');
        
        if (/^4/.test(number)) return 'Visa';
        if (/^5[1-5]/.test(number)) return 'Mastercard';
        if (/^3[47]/.test(number)) return 'American Express';
        if (/^6/.test(number)) return 'Discover';
        
        return 'Unknown';
    }

    /**
     * Require authentication for protected pages
     */
    static requireAuth() {
        if (!this.isLoggedIn()) {
            window.location.href = '../auth/login.html';
            return false;
        }
        return true;
    }

    /**
     * Require active subscription for premium content
     */
    static requireSubscription() {
        if (!this.requireAuth()) {
            return false;
        }

        if (!this.hasActiveSubscription()) {
            window.location.href = '../auth/subscribe.html';
            return false;
        }
        
        return true;
    }
}

// Initialize authentication system
AuthManager.init();

// Export for use in other modules
/* global module */
if (typeof module !== 'undefined' && module.exports) {
    module.exports = AuthManager;
}