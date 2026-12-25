namespace QuestClass.Core.Features.Grades.Shared
{
    /// <summary>The gradebook of a course: every student of the group with their grades.</summary>
    /// <param name="GroupId">The group.</param>
    /// <param name="GroupName">Its name.</param>
    /// <param name="Sections">The sections with graded activities, in course order.</param>
    /// <param name="Students">Every student of the group, sorted by name.</param>
    public sealed record GradebookResponse(
        Guid GroupId,
        string GroupName,
        IReadOnlyList<GradeSectionResponse> Sections,
        IReadOnlyList<StudentGradesResponse> Students);

    /// <summary>A student's own grades.</summary>
    /// <param name="GroupId">The group.</param>
    /// <param name="Sections">The sections with graded activities the student can see, in course order.</param>
    /// <param name="Entries">One per item of the sections, in the same order.</param>
    public sealed record MyGradesResponse(
        Guid GroupId,
        IReadOnlyList<GradeSectionResponse> Sections,
        IReadOnlyList<GradeEntryResponse> Entries);

    /// <param name="SectionId">The section.</param>
    /// <param name="Title">Its title.</param>
    /// <param name="Items">Its graded activities, never empty.</param>
    public sealed record GradeSectionResponse(Guid SectionId, string Title, IReadOnlyList<GradeItemResponse> Items);

    /// <summary>A graded activity: one column of the gradebook.</summary>
    /// <param name="ActivityId">The activity.</param>
    /// <param name="Kind">assignment or quiz.</param>
    /// <param name="Title">Its title.</param>
    /// <param name="MaxPoints">The most points, more than 0.</param>
    /// <param name="DueAt">assignment: the deadline; quiz: the closing time or null.</param>
    /// <param name="Hidden">Hidden from students (only the teacher gets it) and not counted in any total.</param>
    public sealed record GradeItemResponse(
        Guid ActivityId,
        string Kind,
        string Title,
        decimal MaxPoints,
        DateTimeOffset? DueAt,
        bool Hidden);

    /// <param name="StudentId">The student.</param>
    /// <param name="DisplayName">"First Last".</param>
    /// <param name="Login">The LABS login.</param>
    /// <param name="Entries">One per item of the sections, in the same order.</param>
    public sealed record StudentGradesResponse(
        Guid StudentId,
        string DisplayName,
        string Login,
        IReadOnlyList<GradeEntryResponse> Entries);

    /// <summary>Where one student stands with one graded activity.</summary>
    /// <param name="ActivityId">The activity.</param>
    /// <param name="Status">none, submitted, late or graded; a quiz is graded once an attempt is submitted.</param>
    /// <param name="Points">The points that count; null until graded.</param>
    /// <param name="Missing">Nothing handed in or graded and dueAt has passed; never for a hidden activity.</param>
    /// <param name="Late">assignment: handed in after dueAt, also once graded; quiz: false.</param>
    /// <param name="SubmittedAt">assignment: the last hand-in; quiz: the end of the counted attempt.</param>
    /// <param name="GradedAt">assignment: when it was graded; quiz: as submittedAt.</param>
    /// <param name="GradedBy">assignment: the teacher's name; quiz: null.</param>
    /// <param name="Feedback">assignment: the teacher's comment, "" when none; quiz: "".</param>
    /// <param name="AttemptId">quiz: the counted attempt; assignment: null.</param>
    public sealed record GradeEntryResponse(
        Guid ActivityId,
        string Status,
        decimal? Points,
        bool Missing,
        bool Late,
        DateTimeOffset? SubmittedAt,
        DateTimeOffset? GradedAt,
        string? GradedBy,
        string Feedback,
        Guid? AttemptId);
}
