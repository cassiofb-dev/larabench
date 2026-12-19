use laravel::prelude::*;

use crate::http::handlers::benchmark;

pub fn routes(route: &mut Router) {
    route.get("/hello", benchmark::hello);
    route.post("/login", benchmark::login);
    route.get("/simple", benchmark::simple);
    route.get("/paginated", benchmark::paginated);
    route.get("/complex", benchmark::complex);
    route.get("/report/csv", benchmark::report_csv);
}
