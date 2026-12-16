using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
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

        /// <summary>The same moment as <paramref name="expected"/>, written in UTC.</summary>
        protected static void ShouldBeUtc(DateTimeOffset? actual, DateTimeOffset expected)
        {
            actual.ShouldBe(expected);
            actual!.Value.Offset.ShouldBe(TimeSpan.Zero);
        }

        /// <summary>The start of a real PDF: the server checks the first bytes, not the name.</summary>
        protected static byte[] PdfBytes(string text = "Sylabus")
        {
            return Encoding.ASCII.GetBytes($"%PDF-1.4\n% {text}\n%%EOF\n");
        }

        /// <summary>A PNG signature and a little more: enough for the server to recognise the image.</summary>
        protected static byte[] PngBytes(int length = 64)
        {
            var bytes = new byte[length];
            new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }.CopyTo(bytes, 0);
            bytes[^1] = (byte)Random.Shared.Next(256);

            return bytes;
        }

        /// <summary>A multipart form; <paramref name="file"/> goes to the field <c>file</c>.</summary>
        protected static MultipartFormDataContent Form(
            (string Name, byte[] Content, string ContentType)? file,
            params (string Name, string Value)[] fields)
        {
            var form = new MultipartFormDataContent();

            if (file is { } value)
            {
                var content = new ByteArrayContent(value.Content);
                content.Headers.ContentType = MediaTypeHeaderValue.Parse(value.ContentType);
                form.Add(content, "file", value.Name);
            }

            foreach (var (name, text) in fields)
            {
                form.Add(new StringContent(text), name);
            }

            return form;
        }

        protected static MultipartFormDataContent FileActivityForm(
            string fileName,
            byte[] content,
            string title = "Sylabus",
            bool hidden = false)
        {
            return Form((fileName, content, "application/pdf"), ("kind", "file"), ("title", title), ("summary", ""), ("hidden", hidden ? "true" : "false"));
        }

        protected async Task<CourseActivityResponse> CreateFileActivityAsync(
            Guid sectionId,
            string fileName = "Sylabus.pdf",
            byte[]? content = null,
            bool hidden = false)
        {
            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Post,
                $"{CourseUrl}/sections/{sectionId}/activities",
                FileActivityForm(fileName, content ?? PdfBytes(), hidden: hidden));
            response.StatusCode.ShouldBe(HttpStatusCode.Created);

            return (await response.Content.ReadFromJsonAsync<CourseActivityResponse>())!;
        }

        protected async Task<CourseBannerResponse> UploadBannerAsync(byte[]? image = null, string focusX = "0.5", string focusY = "0.5")
        {
            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Put,
                $"{CourseUrl}/banner",
                Form(("baner.png", image ?? PngBytes(), "image/png"), ("focusX", focusX), ("focusY", focusY)));
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<CourseBannerResponse>())!;
        }

        /// <summary>Stored files in a media folder ("activities" or "banners").</summary>
        protected int StoredFileCount(string folder)
        {
            var path = Path.Combine(Fixture.Factory.MediaRoot, folder);

            return Directory.Exists(path) ? Directory.GetFiles(path).Length : 0;
        }

        protected async Task<CourseAnnouncementResponse> CreateAnnouncementAsync(string title, string body)
        {
            var response = await SendAsAsync(Teacher, HttpMethod.Post, $"{CourseUrl}/announcements", new { title, body });
            response.StatusCode.ShouldBe(HttpStatusCode.Created);

            return (await response.Content.ReadFromJsonAsync<CourseAnnouncementResponse>())!;
        }
    }
}
