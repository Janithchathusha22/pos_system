<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Category;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class CategoryController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name.en' => ['required', 'string', 'max:80'],
            'name.si' => ['nullable', 'string', 'max:80'],
            'name.ta' => ['nullable', 'string', 'max:80'],
        ]);

        Category::create(['name' => $data['name'], 'sort_order' => Category::max('sort_order') + 1]);

        return back()->with('success', __('Category added.'));
    }

    public function destroy(Category $category): RedirectResponse
    {
        $category->delete();

        return back()->with('success', __('Category deleted.'));
    }
}
