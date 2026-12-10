namespace QuestClass.Core.Features.Courses.Shared
{
    /// <summary>The <c>Course</c> shape of <c>frontend/src/api/course.ts</c>.</summary>
    /// <param name="GroupId">The group; the group is the course.</param>
    /// <param name="Name">The group's name.</param>
    /// <param name="TeacherName">The group's teacher, "First Last".</param>
    /// <param name="About">Plain-text description, "" when none.</param>
    /// <param name="Code">Course code, "" when none.</param>
    /// <param name="StartsOn">First day of the term, or null; set together with <paramref name="EndsOn"/>.</param>
    /// <param name="EndsOn">Last day of the term, or null.</param>
    /// <param name="Breaks">Breaks inside the term, by their first day.</param>
    /// <param name="Banner">The course banner, or null while there is none.</param>
    /// <param name="Sections">Sections in the teacher's order; a student gets no hidden activities.</param>
    /// <param name="Announcements">Newest first.</param>
    /// <param name="CanEdit">True only for the teacher of an active group.</param>
    public sealed record CourseResponse(
        Guid GroupId,
        string Name,
        string TeacherName,
        string About,
        string Code,
        DateOnly? StartsOn,
        DateOnly? EndsOn,
        IReadOnlyList<CourseBreakResponse> Breaks,
        CourseBannerResponse? Banner,
        IReadOnlyList<CourseSectionResponse> Sections,
        IReadOnlyList<CourseAnnouncementResponse> Announcements,
        bool CanEdit);

    public sealed record CourseBreakResponse(DateOnly StartsOn, DateOnly EndsOn, string Label);

    /// <summary>The public banner image and its focal point (0–1 from the left and from the top).</summary>
    public sealed record CourseBannerResponse(string Url, double FocusX, double FocusY);

    public sealed record CourseSectionResponse(
        Guid Id,
        string Title,
        string Summary,
        IReadOnlyList<CourseActivityResponse> Activities);

    /// <summary>A course activity; the fields of the other kinds are null.</summary>
    /// <param name="Id">Activity id.</param>
    /// <param name="SectionId">The section it is in.</param>
    /// <param name="Kind">"page", "link", "file", "meeting" or "assignment".</param>
    /// <param name="Title">Title.</param>
    /// <param name="Summary">Short description, "" when none.</param>
    /// <param name="Hidden">Hidden from students (they never receive it).</param>
    /// <param name="Body">page: plain text; assignment: the instructions.</param>
    /// <param name="Url">link: the target; meeting: an optional online room.</param>
    /// <param name="StartsAt">meeting: start.</param>
    /// <param name="EndsAt">meeting: optional end.</param>
    /// <param name="Place">meeting: where.</param>
    /// <param name="File">file: name, size and type of the stored file.</param>
    /// <param name="DueAt">assignment: the deadline.</param>
    /// <param name="MaxPoints">assignment: the most points, a whole number from 1 to 1000.</param>
    /// <param name="LateAllowed">assignment: work is still taken after the deadline, marked late.</param>
    /// <param name="MyResult">assignment, for a student only: where their own work stands.</param>
    /// <param name="SubmissionCounts">assignment, for the teacher only: how many students handed in and were graded.</param>
    /// <param name="CreatedAt">When it was created.</param>
    /// <param name="UpdatedAt">When it last changed.</param>
    public sealed record CourseActivityResponse(
        Guid Id,
        Guid SectionId,
        string Kind,
        string Title,
        string Summary,
        bool Hidden,
        string? Body,
        string? Url,
        DateTimeOffset? StartsAt,
        DateTimeOffset? EndsAt,
        string? Place,
        CourseFileResponse? File,
        DateTimeOffset? DueAt,
        int? MaxPoints,
        bool? LateAllowed,
        ActivityResultResponse? MyResult,
        SubmissionCountsResponse? SubmissionCounts,
        DateTimeOffset CreatedAt,
        DateTimeOffset UpdatedAt);

    public sealed record CourseFileResponse(string Name, long Size, string ContentType);

    /// <summary>A student's own result on a gradable activity.</summary>
    /// <param name="Status">"none", "submitted", "late" or "graded".</param>
    /// <param name="Points">The grade, null until graded.</param>
    /// <param name="GradedAt">When it was graded, null until then.</param>
    public sealed record ActivityResultResponse(string Status, int? Points, DateTimeOffset? GradedAt);

    /// <summary>The work on a gradable activity across the group's current students.</summary>
    /// <param name="Students">The group's students.</param>
    /// <param name="Submitted">Students who handed something in, graded or not.</param>
    /// <param name="Graded">Students with a grade.</param>
    public sealed record SubmissionCountsResponse(int Students, int Submitted, int Graded);

    public sealed record CourseAnnouncementResponse(
        Guid Id,
        string Title,
        string Body,
        string AuthorName,
        DateTimeOffset CreatedAt,
        DateTimeOffset UpdatedAt);
}
