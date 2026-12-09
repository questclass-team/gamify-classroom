namespace QuestClass.Core.Features.Courses.UpdateCourse
{
    /// <summary>The whole course details; every field is sent (empty values clear).</summary>
    /// <param name="About">Plain-text description, at most 4000 characters after trimming; "" for none.</param>
    /// <param name="Code">Course code, at most 40 characters after trimming; "" for none.</param>
    /// <param name="StartsOn">First day of the term ("YYYY-MM-DD"), or null together with <paramref name="EndsOn"/>.</param>
    /// <param name="EndsOn">Last day of the term, not before <paramref name="StartsOn"/>, or null.</param>
    /// <param name="Breaks">At most 10 breaks inside the term; [] for none.</param>
    public sealed record UpdateCourseRequest(
        string? About,
        string? Code,
        DateOnly? StartsOn,
        DateOnly? EndsOn,
        IReadOnlyList<CourseBreakRequest>? Breaks);

    /// <param name="StartsOn">First day of the break.</param>
    /// <param name="EndsOn">Last day, not before the first.</param>
    /// <param name="Label">Name of the break, at most 60 characters after trimming.</param>
    public sealed record CourseBreakRequest(DateOnly? StartsOn, DateOnly? EndsOn, string? Label);
}
