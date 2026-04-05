<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Task;
use Illuminate\Http\Request;

class TaskController extends Controller
{
    /**
     * GET /api/tasks
     * Return all tasks
     */
    public function index()
    {
        $tasks = Task::orderBy('created_at', 'desc')->get();
        return response()->json($tasks);
    }

    /**
     * POST /api/tasks
     * Create a new task
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'title'       => 'required|string|max:255',
            'description' => 'nullable|string',
            'due_date'    => 'nullable|string',  // ✅ string, not date — handles empty string from frontend
            'priority'    => 'required|in:low,medium,high',
            'status'      => 'required|in:pending,completed',
        ]);

        // Remove empty due_date so it doesn't get saved as ""
        if (isset($validated['due_date']) && $validated['due_date'] === '') {
            unset($validated['due_date']);
        }

        $task = Task::create($validated);

        return response()->json([
            'message' => 'Task created successfully',
            'task'    => $task,
        ], 201);
    }

    /**
     * GET /api/tasks/{task}
     * Return a single task
     */
    public function show(Task $task)
    {
        return response()->json($task);
    }

    /**
     * PUT /api/tasks/{task}
     * Update a task (including toggling status)
     */
    public function update(Request $request, Task $task)
    {
        $validated = $request->validate([
            'title'       => 'sometimes|string|max:255',
            'description' => 'nullable|string',
            'due_date'    => 'nullable|string',  // ✅ string, not date
            'priority'    => 'sometimes|in:low,medium,high',
            'status'      => 'sometimes|in:pending,completed',
        ]);

        // Remove empty due_date
        if (isset($validated['due_date']) && $validated['due_date'] === '') {
            unset($validated['due_date']);
        }

        $task->update($validated);

        return response()->json([
            'message' => 'Task updated successfully',
            'task'    => $task,
        ]);
    }

    /**
     * PATCH /api/tasks/{task}/complete
     * Mark a task as completed
     */
    public function complete(Task $task)
    {
        $task->update(['status' => 'completed']);

        return response()->json([
            'message' => 'Task marked complete',
            'task' => $task,
        ]);
    }

    /**
     * DELETE /api/tasks/{task}
     * Delete a task
     */
    public function destroy(Task $task)
    {
        $task->delete();

        return response()->json([
            'message' => 'Task deleted successfully',
        ]);
    }
}