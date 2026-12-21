using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Entities;
using QuestClass.Core.IntegrationTests.Infrastructure;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Repositories
{
    public sealed class GroupRepositoryTests : IntegrationTestBase
    {
        public GroupRepositoryTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task GetByTeacherAsync_ShouldSortNamesInPolishOrder()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            foreach (var name in new[] { "Zajęcia", "Ćwiczenia", "algorytmy", "Łamigłówki", "Bazy", "Lab" })
            {
                await AddGroupAsync(teacher, name);
            }

            var groups = await GetByTeacherAsync(teacher.Id);

            // The database default (bytes) would give: Bazy, Lab, Zajęcia, algorytmy, Ćwiczenia, Łamigłówki.
            groups.Select(item => item.Group.Name)
                .ShouldBe(["algorytmy", "Bazy", "Ćwiczenia", "Lab", "Łamigłówki", "Zajęcia"]);
        }

        [Fact]
        public async Task GetByTeacherAsync_ShouldReturnOnlyTheTeachersActiveGroups()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            await AddGroupAsync(teacher, "Moja grupa");
            await AddGroupAsync(otherTeacher, "Cudza grupa");
            await SoftDeleteAsync(await AddGroupAsync(teacher, "Usunięta grupa"));

            var groups = await GetByTeacherAsync(teacher.Id);

            groups.ShouldHaveSingleItem().Group.Name.ShouldBe("Moja grupa");
        }

        [Fact]
        public async Task GetByTeacherAsync_ShouldCountOnlyStudentsWhoseAccountsExist()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher);
            var emptyGroup = await AddGroupAsync(teacher, "Pusta grupa");
            var student = await AddUserAsync("student");
            var deletedStudent = await AddUserAsync("kwojcik");
            await AddGroupMemberAsync(group, student);
            await AddGroupMemberAsync(group, deletedStudent);
            await SoftDeleteAsync(deletedStudent);

            var groups = await GetByTeacherAsync(teacher.Id);

            groups.Single(item => item.Group.Id == group.Id).StudentCount.ShouldBe(1);
            groups.Single(item => item.Group.Id == emptyGroup.Id).StudentCount.ShouldBe(0);
        }

        [Fact]
        public async Task GetOwnedAsync_ShouldReturnNullForAnotherTeachersOrDeletedGroup()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            var own = await AddGroupAsync(teacher);
            var foreign = await AddGroupAsync(otherTeacher);
            var deleted = await AddGroupAsync(teacher);
            await SoftDeleteAsync(deleted);

            using var scope = CreateScope();
            var repository = scope.ServiceProvider.GetRequiredService<IGroupRepository>();

            (await repository.GetOwnedAsync(own.Id, teacher.Id)).ShouldNotBeNull().Name.ShouldBe(own.Name);
            (await repository.GetOwnedAsync(foreign.Id, teacher.Id)).ShouldBeNull();
            (await repository.GetOwnedAsync(deleted.Id, teacher.Id)).ShouldBeNull();
            (await repository.GetOwnedAsync(Guid.CreateVersion7(), teacher.Id)).ShouldBeNull();
        }

        [Fact]
        public async Task GetStudentsAsync_ShouldSortByNameInPolishOrderAndSkipDeletedAccounts()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher);
            var zajac = await AddUserAsync("azajac", firstName: "Anna", lastName: "Zając");
            var cwik = await AddUserAsync("acwik", firstName: "Anna", lastName: "Ćwik");
            var lucja = await AddUserAsync("lnowak", firstName: "Łucja", lastName: "Nowak");
            var deleted = await AddUserAsync("bkowal", firstName: "Bartek", lastName: "Kowal");
            foreach (var student in new[] { zajac, cwik, lucja, deleted })
            {
                await AddGroupMemberAsync(group, student);
            }

            await SoftDeleteAsync(deleted);

            using var scope = CreateScope();
            var students = await scope.ServiceProvider.GetRequiredService<IGroupRepository>().GetStudentsAsync(group.Id);

            students.Select(item => item.Student.DisplayName).ShouldBe(["Anna Ćwik", "Anna Zając", "Łucja Nowak"]);
        }

        [Fact]
        public async Task GroupMembers_ShouldNotAllowTheSameStudentTwiceInOneGroup()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher);
            var otherGroup = await AddGroupAsync(teacher, "Druga grupa");
            var student = await AddUserAsync("student");
            await AddGroupMemberAsync(group, student);

            // The same student in another group is fine; in the same group the key refuses it.
            await AddGroupMemberAsync(otherGroup, student);
            await Should.ThrowAsync<DbUpdateException>(
                () => AddGroupMemberAsync(group, student));
        }

        [Fact]
        public async Task GetByTeacherAsync_ShouldSplitActiveAndArchivedGroups()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var archivedAt = new DateTimeOffset(2027, 2, 1, 12, 0, 0, TimeSpan.Zero);
            await AddGroupAsync(teacher, "Aktywna");
            await AddGroupAsync(teacher, "Zarchiwizowana", archivedAt);
            await SoftDeleteAsync(await AddGroupAsync(teacher, "Usunięta zarchiwizowana", archivedAt));

            var active = await GetByTeacherAsync(teacher.Id);
            var archived = await GetByTeacherAsync(teacher.Id, archived: true);

            active.ShouldHaveSingleItem().Group.Name.ShouldBe("Aktywna");
            var archivedGroup = archived.ShouldHaveSingleItem().Group;
            archivedGroup.Name.ShouldBe("Zarchiwizowana");
            archivedGroup.ArchivedAt.ShouldBe(archivedAt);
        }

        [Fact]
        public async Task ArchiveAsync_ShouldKeepTheFirstArchiveTimeAndLogItOnce()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var group = await AddGroupAsync(teacher);
            var first = new DateTimeOffset(2027, 2, 1, 12, 0, 0, TimeSpan.Zero);

            (await ArchiveAsync(group, teacher, first)).ShouldBeTrue();
            (await ArchiveAsync(group, teacher, first.AddDays(1))).ShouldBeFalse();

            (await GetOwnedAsync(group.Id, teacher.Id))!.ArchivedAt.ShouldBe(first);
            using var scope = CreateScope();
            var logged = await scope.ServiceProvider.GetRequiredService<CoreDbContext>().AuditEvents.ToListAsync();
            logged.ShouldHaveSingleItem().At.ShouldBe(first);
        }

        [Fact]
        public async Task TryRenameAsync_ShouldRenameOnlyAnActiveGroup()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var active = await AddGroupAsync(teacher, "Stara nazwa");
            var archived = await AddGroupAsync(teacher, "Archiwum", DateTimeOffset.UtcNow);

            using var scope = CreateScope();
            var repository = scope.ServiceProvider.GetRequiredService<IGroupRepository>();

            (await repository.TryRenameAsync(active.Id, "Nowa nazwa")).ShouldBeTrue();
            (await repository.TryRenameAsync(archived.Id, "Nowa nazwa")).ShouldBeFalse();
            (await GetOwnedAsync(active.Id, teacher.Id))!.Name.ShouldBe("Nowa nazwa");
            (await GetOwnedAsync(archived.Id, teacher.Id))!.Name.ShouldBe("Archiwum");
        }

        [Fact]
        public async Task CountActiveByTeacherAsync_ShouldCountOnlyTheTeachersActiveGroups()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            await AddGroupAsync(teacher, "Aktywna 1");
            await AddGroupAsync(teacher, "Aktywna 2");
            await AddGroupAsync(teacher, "Zarchiwizowana", DateTimeOffset.UtcNow);
            await SoftDeleteAsync(await AddGroupAsync(teacher, "Usunięta"));
            await AddGroupAsync(otherTeacher, "Cudza");

            using var scope = CreateScope();
            var repository = scope.ServiceProvider.GetRequiredService<IGroupRepository>();

            (await repository.CountActiveByTeacherAsync(teacher.Id)).ShouldBe(2);
            (await repository.CountActiveByTeacherAsync(Guid.CreateVersion7())).ShouldBe(0);
        }

        [Fact]
        public async Task CountActiveMembershipsAsync_ShouldCountOnlyMembershipsInActiveGroups()
        {
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            var student = await AddUserAsync("kwojcik");
            var classmate = await AddUserAsync("pzielinski");
            var active = await AddGroupAsync(teacher, "Aktywna");
            var archived = await AddGroupAsync(teacher, "Zarchiwizowana", DateTimeOffset.UtcNow);
            var deleted = await AddGroupAsync(teacher, "Usunięta");
            await AddGroupMemberAsync(active, student);
            await AddGroupMemberAsync(archived, student);
            await AddGroupMemberAsync(deleted, student);
            await AddGroupMemberAsync(active, classmate);
            await SoftDeleteAsync(deleted);

            using var scope = CreateScope();
            var repository = scope.ServiceProvider.GetRequiredService<IGroupRepository>();

            (await repository.CountActiveMembershipsAsync(student.Id)).ShouldBe(1);
            (await repository.CountActiveMembershipsAsync(Guid.CreateVersion7())).ShouldBe(0);
        }

        private async Task<IReadOnlyList<GroupWithStudentCount>> GetByTeacherAsync(Guid teacherId, bool archived = false)
        {
            using var scope = CreateScope();

            return await scope.ServiceProvider.GetRequiredService<IGroupRepository>()
                .GetByTeacherAsync(teacherId, archived);
        }

        private async Task<bool> ArchiveAsync(Group group, User teacher, DateTimeOffset archivedAt)
        {
            using var scope = CreateScope();

            return await scope.ServiceProvider.GetRequiredService<IGroupRepository>()
                .ArchiveAsync(group.Id, archivedAt, AuditEvents.GroupArchived(teacher.Id, group, archivedAt));
        }

        private async Task<Group?> GetOwnedAsync(Guid groupId, Guid teacherId)
        {
            using var scope = CreateScope();

            return await scope.ServiceProvider.GetRequiredService<IGroupRepository>().GetOwnedAsync(groupId, teacherId);
        }
    }
}
