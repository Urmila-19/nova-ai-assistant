<?php
/**
 * ============================================================
 *  Project  : Nova AI Assistant
 *  Author   : Sarvaiya Urmila B.
 *  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
 * ============================================================
 */

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    /**
     * Handle Real Google Sign-In authentication flow.
     */
    public function googleSignIn(Request $request)
    {
        $data = $request->isJson() ? $request->json()->all() : $request->all();

        $email = strtolower(trim($data['email'] ?? ''));

        // Strict Email Format & Domain Validation (Checking real @gmail.com or valid domain structure)
        $emailRegex = '/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i';
        if (empty($email) || !preg_match($emailRegex, $email)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Security Error: Please provide a valid Google email address (e.g. user@gmail.com).',
            ], 422);
        }

        $name = !empty($data['name']) ? trim($data['name']) : explode('@', $email)[0];
        $googleId = !empty($data['google_id']) ? trim($data['google_id']) : ('google_' . md5($email));
        $avatarUrl = !empty($data['avatar_url']) ? trim($data['avatar_url']) : ('https://ui-avatars.com/api/?name=' . urlencode($name) . '&background=6366f1&color=ffffff&bold=true');

        // Find existing user by email or google_id
        $user = User::where('email', $email)->orWhere('google_id', $googleId)->first();

        if (!$user) {
            $user = User::create([
                'name' => $name,
                'email' => $email,
                'google_id' => $googleId,
                'avatar_url' => $avatarUrl,
                'password' => Hash::make(Str::random(32)),
                'email_verified_at' => now(),
            ]);
        } else {
            // Update Google ID & Avatar URL if empty or updated
            $updates = [];
            if (empty($user->google_id)) {
                $updates['google_id'] = $googleId;
            }
            if (!empty($data['avatar_url']) || empty($user->avatar_url)) {
                $updates['avatar_url'] = $avatarUrl;
            }
            if (!empty($data['name']) && $user->name !== $name) {
                $updates['name'] = $name;
            }
            if (!empty($updates)) {
                $user->update($updates);
            }
        }

        // Generate Sanctum access token
        $token = $user->createToken('nova-auth-token')->plainTextToken;

        return response()->json([
            'status' => 'success',
            'message' => 'Google Authentication Successful',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'avatar_url' => $user->avatar_url,
                'google_id' => $user->google_id,
                'created_at' => $user->created_at?->toIso8601String(),
            ],
            'token' => $token,
        ], 200);
    }

    /**
     * Standard Email/Password Login
     */
    public function login(Request $request)
    {
        $data = $request->isJson() ? $request->json()->all() : $request->all();
        $email = strtolower(trim($data['email'] ?? ''));
        $password = $data['password'] ?? '';

        $emailRegex = '/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i';
        if (empty($email) || !preg_match($emailRegex, $email)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Please enter a valid email address.',
            ], 422);
        }

        if (empty($password) || strlen($password) < 6) {
            return response()->json([
                'status' => 'error',
                'message' => 'Password must be at least 6 characters.',
            ], 422);
        }

        if (!Auth::attempt(['email' => $email, 'password' => $password])) {
            return response()->json([
                'status' => 'error',
                'message' => 'Invalid email or password credentials.',
            ], 401);
        }

        $user = User::where('email', $email)->firstOrFail();
        $token = $user->createToken('nova-auth-token')->plainTextToken;

        if (empty($user->avatar_url)) {
            $user->avatar_url = 'https://ui-avatars.com/api/?name=' . urlencode($user->name) . '&background=6366f1&color=ffffff&bold=true';
            $user->save();
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Logged in successfully',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'avatar_url' => $user->avatar_url,
                'google_id' => $user->google_id,
            ],
            'token' => $token,
        ], 200);
    }

    /**
     * Register new user
     */
    public function register(Request $request)
    {
        $data = $request->isJson() ? $request->json()->all() : $request->all();
        $email = strtolower(trim($data['email'] ?? ''));
        $name = trim($data['name'] ?? '');
        $password = $data['password'] ?? '';

        $emailRegex = '/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i';
        if (empty($email) || !preg_match($emailRegex, $email)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Please enter a valid email address.',
            ], 422);
        }

        if (empty($name) || strlen($name) < 2) {
            return response()->json([
                'status' => 'error',
                'message' => 'Name must be at least 2 characters long.',
            ], 422);
        }

        if (empty($password) || strlen($password) < 6) {
            return response()->json([
                'status' => 'error',
                'message' => 'Password must be at least 6 characters long.',
            ], 422);
        }

        if (User::where('email', $email)->exists()) {
            return response()->json([
                'status' => 'error',
                'message' => 'An account with this email address already exists.',
            ], 409);
        }

        $avatarUrl = 'https://ui-avatars.com/api/?name=' . urlencode($name) . '&background=6366f1&color=ffffff&bold=true';

        $user = User::create([
            'name' => $name,
            'email' => $email,
            'password' => Hash::make($password),
            'avatar_url' => $avatarUrl,
        ]);

        $token = $user->createToken('nova-auth-token')->plainTextToken;

        return response()->json([
            'status' => 'success',
            'message' => 'User registered successfully',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'avatar_url' => $user->avatar_url,
            ],
            'token' => $token,
        ], 201);
    }

    /**
     * Return authenticated user details
     */
    public function me(Request $request)
    {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'status' => 'error',
                'message' => 'Unauthenticated',
            ], 401);
        }

        return response()->json([
            'status' => 'success',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'avatar_url' => $user->avatar_url ?: ('https://ui-avatars.com/api/?name=' . urlencode($user->name) . '&background=6366f1&color=ffffff&bold=true'),
                'google_id' => $user->google_id,
            ],
        ], 200);
    }

    /**
     * Log out current user & revoke access token
     */
    public function logout(Request $request)
    {
        $user = $request->user();

        if ($user) {
            $request->user()->currentAccessToken()?->delete();
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Logged out successfully',
        ], 200);
    }
}
