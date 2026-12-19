package routes

import (
	"go.laravel.com/config"
	"go.laravel.com/routing"

	"app/handlers/benchmark"
)

func API(route *routing.Router, cfg *config.Config) {
	route.Get("/hello", benchmark.Hello)
	route.Post("/login", benchmark.Login)
	route.Get("/simple", benchmark.Simple)
	route.Get("/paginated", benchmark.Paginated)
	route.Get("/complex", benchmark.Complex)
	route.Get("/report/csv", benchmark.ReportCSV)
}
