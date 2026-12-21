using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Groups.AdminLookup;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Groups
{
    public sealed class AdminGroupsEndpointTests : IntegrationTestBase
    {
        private const string Url = "/api/core/admin/groups";

        public AdminGroupsEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Lookup_ShouldNameTheGroupsThatExistInTheOrderAsked()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher, "Jan", "Kowalski");
            var algorithms = await AddGroupAsync(teacher, "Algorytmy");
            var archivedAt = new DateTimeOffset(2026, 12, 1, 10, 0, 0, TimeSpan.Zero);
            var databases = await AddGroupAsync(teacher, "Bazy danych", archivedAt);
            var removed = await AddGroupAsync(teacher, "Usunięta");
            await SoftDeleteAsync(removed);
            var student = await AddUserAsync("student1");
            var deletedStudent = await AddUserAsync("student2");
            await AddGroupMemberAsync(algorithms, student);
            await AddGroupMemberAsync(algorithms, deletedStudent);
            await SoftDeleteAsync(deletedStudent);

            var ids = string.Join(',', databases.Id, Guid.CreateVersion7(), algorithms.Id, "nie-uuid", removed.Id, algorithms.Id);
            var response = await SendAsAsync(admin, HttpMethod.Get, $"{Url}?ids={ids}");

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await response.Content.ReadFromJsonAsync<List<AdminGroupResponse>>()).ShouldBe([
                new AdminGroupResponse(databases.Id, "Bazy danych", "Jan Kowalski", 0, archivedAt),
                new AdminGroupResponse(algorithms.Id, "Algorytmy", "Jan Kowalski", 1, null)
            ]);
        }

        [Fact]
        public async Task Lookup_WhenTheTeachersAccountWasDeleted_ShouldStillNameThem()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher, "Jan", "Kowalski");
            var group = await AddGroupAsync(teacher, "Algorytmy");
            await SoftDeleteAsync(teacher);

            var groups = await (await SendAsAsync(admin, HttpMethod.Get, $"{Url}?ids={group.Id}"))
                .Content.ReadFromJsonAsync<List<AdminGroupResponse>>();

            groups.ShouldHaveSingleItem().TeacherName.ShouldBe("Jan Kowalski");
        }

        [Fact]
        public async Task Lookup_ShouldReturnTheShapeTheFrontendReads()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var group = await AddGroupAsync(await AddUserAsync("nauczyciel", Role.Teacher));

            var body = await (await SendAsAsync(admin, HttpMethod.Get, $"{Url}?ids={group.Id}"))
                .Content.ReadFromJsonAsync<JsonElement>();

            // frontend/src/api/adminStats.ts: AdminGroup
            body[0].EnumerateObject().Select(property => property.Name)
                .ShouldBe(["id", "name", "teacherName", "studentCount", "archivedAt"]);
        }

        [Theory]
        [InlineData("")]
        [InlineData("?ids=")]
        [InlineData("?ids=,,")]
        public async Task Lookup_WithoutIds_ShouldReturnBadRequest(string query)
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            var response = await SendAsAsync(admin, HttpMethod.Get, Url + query);

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").GetProperty("Ids")[0].GetString().ShouldBe("Give 1 to 50 group ids.");
        }

        [Fact]
        public async Task Lookup_WithMoreThanFiftyIds_ShouldReturnBadRequest()
        {
            var admin = await AddUserAsync("admin", Role.Admin);
            var ids = string.Join(',', Enumerable.Range(0, 51).Select(_ => Guid.CreateVersion7()));

            var response = await SendAsAsync(admin, HttpMethod.Get, $"{Url}?ids={ids}");

            await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
        }

        [Theory]
        [InlineData(Role.Teacher)]
        [InlineData(Role.Student)]
        public async Task Lookup_ForAnyoneButAnAdmin_ShouldBeForbidden(Role role)
        {
            var caller = await AddUserAsync("nauczyciel", role);
            var group = await AddGroupAsync(await AddUserAsync("inny", Role.Teacher));

            var response = await SendAsAsync(caller, HttpMethod.Get, $"{Url}?ids={group.Id}");

            await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden);
        }

        [Fact]
        public async Task Lookup_WithoutAToken_ShouldBeUnauthorized()
        {
            await (await Client.GetAsync($"{Url}?ids={Guid.CreateVersion7()}")).ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        }
    }
}
