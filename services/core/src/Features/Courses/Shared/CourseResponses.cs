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
    /// <param name="Kind">"page", "link", "file", "meeting", "assignment" or "quiz".</param>
    /// <param name="Title">Title.</param>
    /// <param name="Summary">Short description, "" when none.</param>
    /// <param name="Hidden">Hidden from students (they never receive it).</param>
    /// <param name="Body">page: plain text; assignment: the instructions.</param>
    /// <param name="Url">link: the target; meeting: an optional online room.</param>
    /// <param name="StartsAt">meeting: start.</param>
    /// <param name="EndsAt">meeting: optional end.</param>
    /// <param name="Place">meeting: where.</param>
    /// <param name="File">file: name, size and type of the stored file.</param>
    /// <param name="DueAt">assignment: the deadline; quiz: the closing time, null = it stays open.</param>
    /// <param name="MaxPoints">assignment: the most points, a whole number from 1 to 1000; quiz: the sum of its questions.</param>
    /// <param name="LateAllowed">assignment: work is still taken after the deadline, marked late.</param>
    /// <param name="Quiz">quiz: its window, limits and rules.</param>
    /// <param name="MyResult">assignment and quiz, for a student only: where their own work stands.</param>
    /// <param name="SubmissionCounts">
    /// assignment and quiz, for the teacher only: how many students handed in and were graded.
    /// </param>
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
        decimal? MaxPoints,
        bool? LateAllowed,
        CourseQuizResponse? Quiz,
        ActivityResultResponse? MyResult,
        SubmissionCountsResponse? SubmissionCounts,
        DateTimeOffset CreatedAt,
        DateTimeOffset UpdatedAt);

    public sealed record CourseFileResponse(string Name, long Size, string ContentType);

    /// <summary>What the course shows about a quiz; the closing time is the activity's <c>dueAt</c>.</summary>
    /// <param name="OpensAt">Attempts start from this time; null = no waiting.</param>
    /// <param name="TimeLimitMinutes">Minutes for one attempt; null = no limit.</param>
    /// <param name="AttemptsAllowed">Attempts a student has.</param>
    /// <param name="Grading">Which submitted attempt counts: "best" or "last".</param>
    /// <param name="Reveal">When a student may review their attempts: "immediately", "afterClose" or "never".</param>
    /// <param name="QuestionCount">The number of questions; with 0 no attempt starts.</param>
    public sealed record CourseQuizResponse(
        DateTimeOffset? OpensAt,
        int? TimeLimitMinutes,
        int AttemptsAllowed,
        string Grading,
        string Reveal,
        int QuestionCount);

    /// <summary>A student's own result on a gradable activity.</summary>
    /// <param name="Status">"none", "submitted", "late" or "graded"; a quiz has only "none" and "graded".</param>
    /// <param name="Points">The grade, null until graded; for a quiz the points of the attempt that counts.</param>
    /// <param name="GradedAt">When it was graded, null until then; for a quiz the end of the latest attempt.</param>
    public sealed record ActivityResultResponse(string Status, decimal? Points, DateTimeOffset? GradedAt);

    /// <summary>The work on a gradable activity across the group's current students.</summary>
    /// <param name="Students">The group's students.</param>
    /// <param name="Submitted">Students who handed something in, graded or not; quiz: with an ended attempt.</param>
    /// <param name="Graded">Students with a grade; a quiz is graded at once, so the same number.</param>
    public sealed record SubmissionCountsResponse(int Students, int Submitted, int Graded);

    public sealed record CourseAnnouncementResponse(
        Guid Id,
        string Title,
        string Body,
        string AuthorName,
        DateTimeOffset CreatedAt,
        DateTimeOffset UpdatedAt);
}
