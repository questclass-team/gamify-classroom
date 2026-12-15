using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.IntegrationTests.Features.Courses;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Assignments
{
    /// <summary>A group with a course section, and helpers that call the assignment API.</summary>
    public abstract class AssignmentTestBase : CourseTestBase
    {
        protected AssignmentTestBase(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        protected Guid SectionId { get; private set; }

        protected FakeGameRewards Game => Fixture.Factory.GameRewards;

        protected static DateTimeOffset NextWeek => DateTimeOffset.UtcNow.AddDays(7);

        protected static DateTimeOffset LastWeek => DateTimeOffset.UtcNow.AddDays(-7);

        protected async Task GivenCourseSectionAsync(DateTimeOffset? archivedAt = null)
        {
            await GivenGroupAsync();
            SectionId = (await CreateSectionAsync("Tydzień 1")).Id;

            if (archivedAt is not null)
            {
                (await SendAsAsync(Teacher, HttpMethod.Post, $"/api/core/groups/{Group.Id}/archive"))
                    .StatusCode.ShouldBe(HttpStatusCode.OK);
            }
        }

        protected Task<CourseActivityResponse> CreateAssignmentAsync(
            string title = "Historyjki użytkownika",
            DateTimeOffset? dueAt = null,
            int maxPoints = 10,
            bool lateAllowed = false,
            bool hidden = false)
        {
            return CreateActivityAsync(
                SectionId,
                new
                {
                    kind = "assignment",
                    title,
                    body = "Napisz pięć historyjek.",
                    dueAt = dueAt ?? NextWeek,
                    maxPoints,
                    lateAllowed,
                    hidden
                });
        }

        protected string ActivityUrl(Guid activityId)
        {
            return $"{CourseUrl}/activities/{activityId}";
        }

        protected string MyWorkUrl(Guid activityId)
        {
            return $"{ActivityUrl(activityId)}/submission";
        }

        protected string GradeUrl(Guid activityId, Guid studentId)
        {
            return $"{ActivityUrl(activityId)}/submissions/{studentId}/grade";
        }

        /// <summary>A hand-in form: the answer, new files (field <c>files</c>) and the ids of files to keep.</summary>
        protected static MultipartFormDataContent WorkForm(
            string? text = null,
            IEnumerable<(string Name, byte[] Content)>? files = null,
            IEnumerable<Guid>? keep = null)
        {
            var form = new MultipartFormDataContent();

            if (text is not null)
            {
                form.Add(new StringContent(text), "text");
            }

            foreach (var (name, content) in files ?? [])
            {
                var part = new ByteArrayContent(content);
                part.Headers.ContentType = MediaTypeHeaderValue.Parse("application/octet-stream");
                form.Add(part, "files", name);
            }

            foreach (var id in keep ?? [])
            {
                form.Add(new StringContent(id.ToString()), "keepFileIds");
            }

            return form;
        }

        protected async Task<SubmissionResponse> SubmitAsync(Guid activityId, MultipartFormDataContent form, User? student = null)
        {
            var response = await SendAsAsync(student ?? Student, HttpMethod.Put, MyWorkUrl(activityId), form);
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<SubmissionResponse>())!;
        }

        protected async Task<SubmissionResponse> GetMyWorkAsync(Guid activityId, User? student = null)
        {
            var response = await SendAsAsync(student ?? Student, HttpMethod.Get, MyWorkUrl(activityId));
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<SubmissionResponse>())!;
        }

        protected async Task<SubmissionRowResponse> GradeAsync(
            Guid activityId,
            int points,
            string feedback = "Dobrze.",
            User? student = null)
        {
            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Put,
                GradeUrl(activityId, (student ?? Student).Id),
                new { points, feedback });
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<SubmissionRowResponse>())!;
        }

        protected async Task<IReadOnlyList<SubmissionRowResponse>> ListWorkAsync(Guid activityId)
        {
            var response = await SendAsAsync(Teacher, HttpMethod.Get, $"{ActivityUrl(activityId)}/submissions");
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<List<SubmissionRowResponse>>())!;
        }

        /// <summary>The activity as <paramref name="caller"/> sees it in the course.</summary>
        protected async Task<CourseActivityResponse> ActivityInCourseAsync(User caller, Guid activityId)
        {
            return (await GetCourseAsync(caller)).Sections.SelectMany(section => section.Activities)
                .Single(activity => activity.Id == activityId);
        }
    }
}
