<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

class CreateSuperAdmin extends Command
{
    protected $signature = 'pos:super-admin {email} {--name=Super Admin}';

    protected $description = 'Create a super admin login with a random password';

    public function handle(): int
    {
        $email = strtolower(trim((string) $this->argument('email')));

        if (! filter_var($email, FILTER_VALIDATE_EMAIL) || User::where('email', $email)->exists()) {
            $this->error('Enter a valid email that no account uses yet.');

            return self::FAILURE;
        }

        $password = Str::password(16, symbols: false);
        User::create([
            'name' => $this->option('name'),
            'email' => $email,
            'password' => $password,
            'locale' => 'en',
            'is_active' => true,
            'is_super_admin' => true,
        ]);

        $this->info("Super admin created: {$email}");
        $this->line("Password (shown once): {$password}");

        return self::SUCCESS;
    }
}
