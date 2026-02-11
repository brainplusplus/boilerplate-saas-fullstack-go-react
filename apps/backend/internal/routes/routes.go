package routes

import (
	"net/http"

	"boilerplate-saas-backend/internal/handlers"
	"boilerplate-saas-backend/internal/infrastructure"
	"boilerplate-saas-backend/internal/middleware"
	dbRepo "boilerplate-saas-backend/internal/repositories/db"
	emailRepo "boilerplate-saas-backend/internal/repositories/email"
	"boilerplate-saas-backend/internal/services"

	"github.com/labstack/echo/v4"
	"gorm.io/gorm"
)

// SetupRoutes configures all API routes with dependency injection
func SetupRoutes(e *echo.Echo, db *gorm.DB) {
	// Initialize SMTP client
	smtpClient := infrastructure.NewSmtpClient()

	// ===== Repositories =====
	userRepo := dbRepo.NewUserRepository(db)
	tableSettingRepo := dbRepo.NewTableSettingRepository(db)
	backgroundJobRepo := dbRepo.NewBackgroundJobRepository(db)
	emailAuthRepo := emailRepo.NewEmailAuthRepository(smtpClient)

	// ===== Services =====
	authService := services.NewAuthService(userRepo, emailAuthRepo)
	tableSettingService := services.NewTableSettingService(tableSettingRepo)
	backgroundJobService := services.NewBackgroundJobService(backgroundJobRepo)

	// ===== Handlers =====
	authHandler := handlers.NewAuthHandler(authService)
	userHandler := handlers.NewUserHandler(authService)
	tableSettingHandler := handlers.NewTableSettingHandler(tableSettingService)
	backgroundJobHandler := handlers.NewBackgroundJobHandler(backgroundJobService)

	// ===== API Routes =====
	api := e.Group("/api")

	// Health check
	api.GET("/health", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]string{
			"status": "ok",
		})
	})

	// Public routes (no auth required)
	auth := api.Group("/auth")
	auth.POST("/login", authHandler.Login)
	auth.POST("/verify-otp", authHandler.VerifyOtp)
	auth.POST("/forgot-password", authHandler.ForgotPassword)
	auth.POST("/reset-password", authHandler.ResetPassword)

	// Protected routes (auth required)
	protected := api.Group("")
	protected.Use(middleware.AuthMiddleware(authService))

	// Auth - protected
	protected.GET("/auth/me", authHandler.GetMe)
	protected.POST("/auth/change-password", authHandler.ChangePassword)

	// Users (admin only in practice, but protected by auth)
	protected.GET("/users", userHandler.GetAll)
	protected.GET("/users/:id", userHandler.GetByID)
	protected.POST("/users", userHandler.Create)
	protected.PUT("/users/:id", userHandler.Update)
	protected.DELETE("/users/:id", userHandler.Delete)

	// Table Settings
	protected.GET("/table-settings/:module", tableSettingHandler.Get)
	protected.POST("/table-settings/:module", tableSettingHandler.Save)
	protected.DELETE("/table-settings/:module", tableSettingHandler.Delete)

	// Background Jobs
	protected.GET("/background-jobs", backgroundJobHandler.GetAll)
	protected.GET("/background-jobs/active", backgroundJobHandler.GetActive)
	protected.GET("/background-jobs/:id", backgroundJobHandler.GetByID)
	protected.POST("/background-jobs/search", backgroundJobHandler.Search)
}
