using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace QuestClass.Core.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddAssignments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_course_activities_kind",
                schema: "core",
                table: "course_activities");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "due_at",
                schema: "core",
                table: "course_activities",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "late_allowed",
                schema: "core",
                table: "course_activities",
                type: "boolean",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "max_points",
                schema: "core",
                table: "course_activities",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "assignment_submissions",
                schema: "core",
                columns: table => new
                {
                    activity_id = table.Column<Guid>(type: "uuid", nullable: false),
                    student_id = table.Column<Guid>(type: "uuid", nullable: false),
                    submitted_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    text = table.Column<string>(type: "character varying(20000)", maxLength: 20000, nullable: false),
                    points = table.Column<int>(type: "integer", nullable: true),
                    feedback = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    graded_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    graded_by_id = table.Column<Guid>(type: "uuid", nullable: true),
                    rewarded_points = table.Column<int>(type: "integer", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_assignment_submissions", x => new { x.activity_id, x.student_id });
                    table.CheckConstraint("ck_assignment_submissions_grade", "(points IS NULL) = (graded_at IS NULL) AND (points IS NULL) = (feedback IS NULL) AND (points IS NULL OR points >= 0)");
                    table.CheckConstraint("ck_assignment_submissions_handed_in_or_graded", "submitted_at IS NOT NULL OR points IS NOT NULL");
                    table.CheckConstraint("ck_assignment_submissions_rewarded_points", "rewarded_points >= 0");
                    table.ForeignKey(
                        name: "fk_assignment_submissions_course_activities_activity_id",
                        column: x => x.activity_id,
                        principalSchema: "core",
                        principalTable: "course_activities",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_assignment_submissions_users_graded_by_id",
                        column: x => x.graded_by_id,
                        principalSchema: "core",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_assignment_submissions_users_student_id",
                        column: x => x.student_id,
                        principalSchema: "core",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "assignment_submission_files",
                schema: "core",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    activity_id = table.Column<Guid>(type: "uuid", nullable: false),
                    student_id = table.Column<Guid>(type: "uuid", nullable: false),
                    key = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    name = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    size = table.Column<long>(type: "bigint", nullable: false),
                    content_type = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    added_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_assignment_submission_files", x => x.id);
                    table.ForeignKey(
                        name: "fk_assignment_submission_files_assignment_submissions_activity",
                        columns: x => new { x.activity_id, x.student_id },
                        principalSchema: "core",
                        principalTable: "assignment_submissions",
                        principalColumns: new[] { "activity_id", "student_id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.AddCheckConstraint(
                name: "ck_course_activities_assignment",
                schema: "core",
                table: "course_activities",
                sql: "kind <> 'assignment' OR (due_at IS NOT NULL AND late_allowed IS NOT NULL AND max_points BETWEEN 1 AND 1000)");

            migrationBuilder.AddCheckConstraint(
                name: "ck_course_activities_kind",
                schema: "core",
                table: "course_activities",
                sql: "kind IN ('page', 'link', 'file', 'meeting', 'assignment')");

            migrationBuilder.CreateIndex(
                name: "ix_assignment_submission_files_activity_id_student_id_added_at",
                schema: "core",
                table: "assignment_submission_files",
                columns: new[] { "activity_id", "student_id", "added_at" });

            migrationBuilder.CreateIndex(
                name: "ix_assignment_submissions_graded_by_id",
                schema: "core",
                table: "assignment_submissions",
                column: "graded_by_id");

            migrationBuilder.CreateIndex(
                name: "ix_assignment_submissions_student_id",
                schema: "core",
                table: "assignment_submissions",
                column: "student_id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "assignment_submission_files",
                schema: "core");

            migrationBuilder.DropTable(
                name: "assignment_submissions",
                schema: "core");

            migrationBuilder.DropCheckConstraint(
                name: "ck_course_activities_assignment",
                schema: "core",
                table: "course_activities");

            migrationBuilder.DropCheckConstraint(
                name: "ck_course_activities_kind",
                schema: "core",
                table: "course_activities");

            migrationBuilder.DropColumn(
                name: "due_at",
                schema: "core",
                table: "course_activities");

            migrationBuilder.DropColumn(
                name: "late_allowed",
                schema: "core",
                table: "course_activities");

            migrationBuilder.DropColumn(
                name: "max_points",
                schema: "core",
                table: "course_activities");

            migrationBuilder.AddCheckConstraint(
                name: "ck_course_activities_kind",
                schema: "core",
                table: "course_activities",
                sql: "kind IN ('page', 'link', 'file', 'meeting')");
        }
    }
}
