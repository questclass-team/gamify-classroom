using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Courses
{
    /// <summary>A group with its teacher and one student, and helpers that call the course API.</summary>
    public abstract class CourseTestBase : IntegrationTestBase
    {
        protected CourseTestBase(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        protected User Teacher { get; private set; } = null!;

        protected User Student { get; private set; } = null!;

        protected Group Group { get; private set; } = null!;

        protected string CourseUrl => $"/api/core/groups/{Group.Id}/course";

        /// <summary>Creates the teacher <c>nauczyciel</c>, the student <c>kwojcik</c> and their group.</summary>
        protected async Task GivenGroupAsync(DateTimeOffset? archivedAt = null)
        {
            Teacher = await AddUserAsync("nauczyciel", Role.Teacher, "Jan", "Kowalski");
            Student = await AddUserAsync("kwojcik", firstName: "Katarzyna", lastName: "Wójcik");
            Group = await AddGroupAsync(Teacher, "Algorytmy", archivedAt);
            await AddGroupMemberAsync(Group, Student);
        }

        protected async Task<CourseResponse> GetCourseAsync(User caller)
        {
            var response = await SendAsAsync(caller, HttpMethod.Get, CourseUrl);
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<CourseResponse>())!;
        }

        protected async Task<CourseSectionResponse> CreateSectionAsync(string title, string summary = "")
        {
            var response = await SendAsAsync(Teacher, HttpMethod.Post, $"{CourseUrl}/sections", new { title, summary });
            response.StatusCode.ShouldBe(HttpStatusCode.Created);

            return (await response.Content.ReadFromJsonAsync<CourseSectionResponse>())!;
        }

        protected async Task<CourseActivityResponse> CreateActivityAsync(Guid sectionId, object body)
        {
            var response = await SendAsAsync(Teacher, HttpMethod.Post, $"{CourseUrl}/sections/{sectionId}/activities", body);
            response.StatusCode.ShouldBe(HttpStatusCode.Created);

            return (await response.Content.ReadFromJsonAsync<CourseActivityResponse>())!;
        }

        protected Task<CourseActivityResponse> CreatePageAsync(Guid sectionId, string title, bool hidden = false)
        {
            return CreateActivityAsync(sectionId, new { kind = "page", title, body = "Treść", hidden });
        }

        protected async Task<CourseAnnouncementResponse> CreateAnnouncementAsync(string title, string body)
        {
            var response = await SendAsAsync(Teacher, HttpMethod.Post, $"{CourseUrl}/announcements", new { title, body });
            response.StatusCode.ShouldBe(HttpStatusCode.Created);

            return (await response.Content.ReadFromJsonAsync<CourseAnnouncementResponse>())!;
        }
    }
}
