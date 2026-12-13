<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class UserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $c = $this->isMethod('post');
        $id = $this->route('user')?->id;

        return [
            'name' => [$c ? 'required' : 'sometimes', 'string', 'max:255'],
            'email' => [$c ? 'required' : 'sometimes', 'email', 'max:255', Rule::unique('users', 'email')->ignore($id)],
            'role_id' => [$c ? 'required' : 'sometimes', 'integer', 'exists:roles,id'],
            'phone' => ['nullable', 'string', 'max:30'],
            'designation' => ['nullable', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
            'password' => [$c ? 'required' : 'nullable', 'string', Password::defaults()],
        ];
    }
}
