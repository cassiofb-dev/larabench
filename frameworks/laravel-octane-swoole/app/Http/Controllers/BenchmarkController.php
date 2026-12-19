<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\Customer;
use App\Models\Institution;
use App\Models\LedgerEntry;
use App\Models\Settlement;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\StreamedResponse;

class BenchmarkController extends Controller
{
    private const JWT_SECRET = 'larabench-benchmark-secret-key-change-in-prod';

    private const CSV_HEADERS = [
        'settlement_id',
        'settlement_batch',
        'status',
        'settled_amount_cents',
        'fee_cents',
        'settled_at',
        'ledger_entry_id',
        'reference_code',
        'entry_type',
        'amount_cents',
        'category',
        'account_id',
        'account_number',
        'account_type',
        'currency',
        'customer_id',
        'full_name',
        'risk_tier',
        'institution_id',
        'institution_code',
        'institution_name',
        'country',
    ];

    public function hello(): JsonResponse
    {
        return response()->json(['message' => 'Hello, World!']);
    }

    public function login(Request $request): JsonResponse
    {
        $username = (string) $request->input('username', '');
        $password = (string) $request->input('password', '');

        if ($username === '' || $password === '') {
            return response()->json(['error' => 'Invalid credentials'], 401);
        }

        $user = User::query()->where('username', $username)->first();
        if ($user === null || ! password_verify($password, $user->password)) {
            return response()->json(['error' => 'Invalid credentials'], 401);
        }

        $token = $this->makeJwt($user->id, $user->username);

        return response()->json([
            'token' => $token,
            'user' => [
                'id' => (int) $user->id,
                'username' => $user->username,
                'email' => $user->email,
            ],
        ]);
    }

    public function simple(): JsonResponse
    {
        return response()->json([
            'institutions' => Institution::query()->orderBy('id')->limit(20)->get(),
            'customers' => Customer::query()->orderBy('id')->limit(20)->get(),
            'accounts' => Account::query()->orderBy('id')->limit(20)->get(),
            'ledger_entries' => LedgerEntry::query()->orderBy('id')->limit(20)->get(),
            'settlements' => Settlement::query()->orderBy('id')->limit(20)->get(),
        ]);
    }

    public function paginated(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $perPage = min(100, max(1, (int) $request->query('per_page', 25)));
        $offset = ($page - 1) * $perPage;
        $limit = $perPage + 1;

        $pack = function ($rows) use ($perPage): array {
            $hasMore = $rows->count() > $perPage;
            return [
                'data' => $rows->slice(0, $perPage)->values(),
                'has_more' => $hasMore,
            ];
        };

        return response()->json([
            'page' => $page,
            'per_page' => $perPage,
            'institutions' => $pack(Institution::query()->orderBy('id')->offset($offset)->limit($limit)->get()),
            'customers' => $pack(Customer::query()->orderBy('id')->offset($offset)->limit($limit)->get()),
            'accounts' => $pack(Account::query()->orderBy('id')->offset($offset)->limit($limit)->get()),
            'ledger_entries' => $pack(LedgerEntry::query()->orderBy('id')->offset($offset)->limit($limit)->get()),
            'settlements' => $pack(Settlement::query()->orderBy('id')->offset($offset)->limit($limit)->get()),
        ]);
    }

    public function complex(Request $request): JsonResponse
    {
        $country = strtoupper(substr((string) $request->query('country', 'US'), 0, 2));
        $status = (string) $request->query('status', 'settled');
        $days = min(365, max(1, (int) $request->query('days', 30)));
        $since = now()->subDays($days);

        $summary = DB::table('settlements as s')
            ->join('ledger_entries as l', 's.ledger_entry_id', '=', 'l.id')
            ->join('accounts as a', 's.account_id', '=', 'a.id')
            ->join('customers as c', 'a.customer_id', '=', 'c.id')
            ->join('institutions as i', 's.institution_id', '=', 'i.id')
            ->select([
                'i.country',
                'c.risk_tier',
                'a.currency',
                'a.account_type',
            ])
            ->selectRaw('COUNT(s.id) AS entry_count')
            ->selectRaw('COALESCE(SUM(s.settled_amount_cents), 0) AS total_settled_cents')
            ->selectRaw('COALESCE(SUM(s.fee_cents), 0) AS total_fees_cents')
            ->selectRaw('COALESCE(AVG(l.amount_cents), 0) AS avg_amount_cents')
            ->selectRaw('COALESCE(MAX(s.settled_amount_cents), 0) AS max_settled_cents')
            ->where('i.country', $country)
            ->where('s.status', $status)
            ->where('s.settled_at', '>=', $since)
            ->groupBy('i.country', 'c.risk_tier', 'a.currency', 'a.account_type')
            ->orderByDesc('total_settled_cents')
            ->limit(50)
            ->get()
            ->map(fn ($r) => [
                'country' => trim($r->country),
                'risk_tier' => $r->risk_tier,
                'currency' => trim($r->currency),
                'account_type' => $r->account_type,
                'entry_count' => (int) $r->entry_count,
                'total_settled_cents' => (int) $r->total_settled_cents,
                'total_fees_cents' => (int) $r->total_fees_cents,
                'avg_amount_cents' => (float) $r->avg_amount_cents,
                'max_settled_cents' => (int) $r->max_settled_cents,
            ]);

        $topInstitutions = DB::table('settlements as s')
            ->join('ledger_entries as l', 's.ledger_entry_id', '=', 'l.id')
            ->join('accounts as a', 's.account_id', '=', 'a.id')
            ->join('customers as c', 'a.customer_id', '=', 'c.id')
            ->join('institutions as i', 's.institution_id', '=', 'i.id')
            ->select(['i.id as institution_id', 'i.code', 'i.name'])
            ->selectRaw('COUNT(DISTINCT c.id) AS customer_count')
            ->selectRaw('COUNT(DISTINCT a.id) AS account_count')
            ->selectRaw('COUNT(s.id) AS settlement_count')
            ->selectRaw('COALESCE(SUM(s.settled_amount_cents), 0) AS total_settled_cents')
            ->where('i.country', $country)
            ->where('s.status', $status)
            ->where('s.settled_at', '>=', $since)
            ->groupBy('i.id', 'i.code', 'i.name')
            ->orderByDesc('total_settled_cents')
            ->limit(10)
            ->get()
            ->map(fn ($r) => [
                'institution_id' => (int) $r->institution_id,
                'code' => $r->code,
                'name' => $r->name,
                'customer_count' => (int) $r->customer_count,
                'account_count' => (int) $r->account_count,
                'settlement_count' => (int) $r->settlement_count,
                'total_settled_cents' => (int) $r->total_settled_cents,
            ]);

        return response()->json([
            'filters' => ['country' => $country, 'status' => $status, 'days' => $days],
            'summary' => $summary,
            'top_institutions' => $topInstitutions,
        ]);
    }

    public function reportCsv(Request $request): StreamedResponse
    {
        $limit = min(100000, max(1, (int) $request->query('limit', 10000)));
        $country = strtoupper(substr((string) $request->query('country', 'US'), 0, 2));

        $query = DB::table('settlements as s')
            ->join('ledger_entries as l', 's.ledger_entry_id', '=', 'l.id')
            ->join('accounts as a', 's.account_id', '=', 'a.id')
            ->join('customers as c', 'a.customer_id', '=', 'c.id')
            ->join('institutions as i', 's.institution_id', '=', 'i.id')
            ->select([
                's.id as settlement_id',
                's.settlement_batch',
                's.status',
                's.settled_amount_cents',
                's.fee_cents',
                's.settled_at',
                'l.id as ledger_entry_id',
                'l.reference_code',
                'l.entry_type',
                'l.amount_cents',
                'l.category',
                'a.id as account_id',
                'a.account_number',
                'a.account_type',
                'a.currency',
                'c.id as customer_id',
                'c.full_name',
                'c.risk_tier',
                'i.id as institution_id',
                'i.code as institution_code',
                'i.name as institution_name',
                'i.country',
            ])
            ->where('i.country', $country)
            ->orderBy('s.id')
            ->limit($limit);

        return response()->streamDownload(function () use ($query): void {
            $out = fopen('php://output', 'w');
            fputcsv($out, self::CSV_HEADERS, ',', '"', '');
            foreach ($query->cursor() as $r) {
                fputcsv($out, [
                    $r->settlement_id,
                    $r->settlement_batch,
                    $r->status,
                    $r->settled_amount_cents,
                    $r->fee_cents,
                    $r->settled_at,
                    $r->ledger_entry_id,
                    $r->reference_code,
                    $r->entry_type,
                    $r->amount_cents,
                    $r->category,
                    $r->account_id,
                    $r->account_number,
                    $r->account_type,
                    trim($r->currency),
                    $r->customer_id,
                    $r->full_name,
                    $r->risk_tier,
                    $r->institution_id,
                    $r->institution_code,
                    $r->institution_name,
                    trim($r->country),
                ], ',', '"', '');
            }
            fclose($out);
        }, 'financial_report.csv', [
            'Content-Type' => 'text/csv; charset=utf-8',
        ]);
    }

    private function makeJwt(int|string $userId, string $username): string
    {
        $secret = (string) env('JWT_SECRET', self::JWT_SECRET);
        $b64 = fn (string $v): string => rtrim(strtr(base64_encode($v), '+/', '-_'), '=');
        $header = $b64(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $now = time();
        $payload = $b64(json_encode([
            'sub' => (string) $userId,
            'username' => $username,
            'iat' => $now,
            'exp' => $now + 86400,
        ]));
        $sig = $b64(hash_hmac('sha256', "{$header}.{$payload}", $secret, true));

        return "{$header}.{$payload}.{$sig}";
    }
}
