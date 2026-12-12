import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { ServiceAreaSelector } from "@/components/companies/ServiceAreaSelector";

const representativeSchema = z.object({
  first_name: z.string().min(1, "First name is required"),
  last_name: z.string().optional(),
  email: z.string().min(1, "Email is required").email("Invalid email address"),
  phone_number: z.string().optional(),
  title: z.string().min(1, "Title is required"),
  service_areas: z.array(z.string()).min(1, "At least one service area is required"),
  receive_bid_notifications: z.boolean().default(false),
  receive_schedule_notifications: z.boolean().default(false),
  receive_po_notifications: z.boolean().default(false),
});

export type InlineRepresentativeData = z.infer<typeof representativeSchema>;

export interface PendingRepresentative extends InlineRepresentativeData {
  id: string; // temporary UUID for list key
}

export interface InlineRepresentativeFormRef {
  validate: () => Promise<boolean>;
  getValues: () => InlineRepresentativeData;
  reset: () => void;
}

interface InlineRepresentativeFormProps {
  companyServiceAreas: string[];
}

const getBlankRepresentativeData = (serviceAreas: string[]): InlineRepresentativeData => ({
  first_name: "",
  last_name: "",
  email: "",
  phone_number: "",
  title: "",
  service_areas: serviceAreas,
  receive_bid_notifications: false,
  receive_schedule_notifications: false,
  receive_po_notifications: false,
});

export const InlineRepresentativeForm = forwardRef<InlineRepresentativeFormRef, InlineRepresentativeFormProps>(
  ({ companyServiceAreas }, ref) => {
    const companyServiceAreasRef = useRef(companyServiceAreas);
    const serviceAreasManuallyEdited = useRef(false);
    companyServiceAreasRef.current = companyServiceAreas;

    const form = useForm<InlineRepresentativeData>({
      resolver: zodResolver(representativeSchema),
      defaultValues: getBlankRepresentativeData(companyServiceAreas),
    });

    const companyServiceAreasKey = companyServiceAreas.join("\n");
    useEffect(() => {
      if (!serviceAreasManuallyEdited.current) {
        form.setValue("service_areas", companyServiceAreasRef.current);
      }
    }, [companyServiceAreasKey, form]);

    useImperativeHandle(ref, () => ({
      validate: () => form.trigger(),
      getValues: () => form.getValues(),
      reset: () => {
        serviceAreasManuallyEdited.current = false;
        form.reset(getBlankRepresentativeData(companyServiceAreasRef.current));
      },
    }));

    return (
      <Form {...form}>
        <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="first_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>First Name <span className="text-destructive">*</span></FormLabel>
                  <FormControl>
                    <Input placeholder="Enter first name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="last_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Last Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter last name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email <span className="text-destructive">*</span></FormLabel>
                <FormControl>
                  <Input type="email" placeholder="Enter email address" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="phone_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone Number</FormLabel>
                  <FormControl>
                    <PhoneInput value={field.value || ""} onChange={field.onChange} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title <span className="text-destructive">*</span></FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select title" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="Estimator">Estimator</SelectItem>
                      <SelectItem value="Project Manager">Project Manager</SelectItem>
                      <SelectItem value="Foreman">Foreman</SelectItem>
                      <SelectItem value="Superintendent">Superintendent</SelectItem>
                      <SelectItem value="Sales Rep">Sales Rep</SelectItem>
                      <SelectItem value="Owner">Owner</SelectItem>
                      <SelectItem value="Office Manager">Office Manager</SelectItem>
                      <SelectItem value="Accountant">Accountant</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="service_areas"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Service Areas <span className="text-destructive">*</span></FormLabel>
                <FormControl>
                  <ServiceAreaSelector
                    selectedAreas={field.value}
                    onAreasChange={(areas) => {
                      serviceAreasManuallyEdited.current = true;
                      field.onChange(areas);
                    }}
                  />
                </FormControl>
                <p className="text-sm text-muted-foreground">
                  Inherited from the company. Change them here if this representative covers different areas.
                </p>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="pt-2">
            <Separator className="mb-4" />
            <p className="text-sm font-medium text-muted-foreground mb-3">Notifications</p>
            
            <div className="space-y-3">
              <FormField
                control={form.control}
                name="receive_bid_notifications"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Receive Bid Notifications</FormLabel>
                    </div>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="receive_schedule_notifications"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Receive Schedule Notifications</FormLabel>
                    </div>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="receive_po_notifications"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Receive PO Notifications</FormLabel>
                    </div>
                  </FormItem>
                )}
              />
            </div>
          </div>
        </div>
      </Form>
    );
  }
);

InlineRepresentativeForm.displayName = "InlineRepresentativeForm";
