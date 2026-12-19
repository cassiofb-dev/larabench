<?php

use App\Http\Controllers\BenchmarkController;
use Illuminate\Support\Facades\Route;

Route::get('/hello', [BenchmarkController::class, 'hello']);
Route::post('/login', [BenchmarkController::class, 'login']);
Route::get('/simple', [BenchmarkController::class, 'simple']);
Route::get('/paginated', [BenchmarkController::class, 'paginated']);
Route::get('/complex', [BenchmarkController::class, 'complex']);
Route::get('/report/csv', [BenchmarkController::class, 'reportCsv']);
